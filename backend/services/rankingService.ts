import "server-only";
import { connectDB } from "@/server/db/connect";
import { assertAdmin, type Actor } from "@/server/auth/actor";
import { Match } from "@/server/models/Match";
import { Registration } from "@/server/models/Registration";
import { RankingRecord } from "@/server/models/RankingRecord";
import { FighterProfile } from "@/server/models/FighterProfile";
import { Division } from "@/server/models/Division";
import { Bracket } from "@/server/models/Bracket";
import { writeAuditLog } from "@/server/audit/log";
import {
  aggregateScopedRankings,
  bestTwoEventPoints,
  compareRankingRows,
  computeRecord,
  scoreBracketEvent,
  superfightEligibleIndices,
  type AggregateRankingInput,
  type DecidedMatch,
} from "./rankingEngine";
import { bindSession, sessionOpts, withTransaction } from "@/server/db/transaction";
import { ConflictError } from "@/server/http/errors";

function scopeKey(division: { gender?: string | null; weightBand?: string | null; experienceLevel?: string | null }) {
  return {
    gender: (division.gender ?? "").trim(),
    weightBand: (division.weightBand ?? "").trim(),
    experienceLevel: (division.experienceLevel ?? "").trim(),
  };
}

function scopeId(scope: { gender: string; weightBand: string; experienceLevel: string }) {
  return `${scope.gender}|${scope.weightBand}|${scope.experienceLevel}`;
}

async function ensureRankingIndexes() {
  // Drop legacy unique-on-userId so a fighter can hold one row per division/weight scope.
  try {
    await RankingRecord.syncIndexes();
  } catch {
    // Index sync can race on first boot; recalculation still proceeds.
  }
}

/** System/outbox path — no interactive admin actor. Still audited. */
export async function recalculateRankingsSystem(systemActorId = "system:outbox") {
  await connectDB();
  await ensureRankingIndexes();
  return recalculateRankingsInTransaction(systemActorId);
}

export async function recalculateRankings(actor: Actor) {
  assertAdmin(actor);
  await connectDB();
  await ensureRankingIndexes();
  return recalculateRankingsInTransaction(actor.userId);
}

async function recalculateRankingsInTransaction(actorId: string) {
  return withTransaction(async (session) => {
    const [brackets, decided, allRegistrations] = await Promise.all([
      bindSession(Bracket.find({}), session).lean(),
      bindSession(Match.find({ status: { $in: ["COMPLETED", "BYE"] } }), session).lean(),
      bindSession(Registration.find({}), session).select("userId eventId divisionId").lean(),
    ]);

    const userIdByRegistrationId = new Map(allRegistrations.map((r) => [String(r._id), String(r.userId)]));

    const divisionIds = [
      ...new Set([
        ...brackets.map((b) => String(b.divisionId)),
        ...allRegistrations.map((r) => String(r.divisionId)),
      ]),
    ];
    const divisions = await bindSession(Division.find({ _id: { $in: divisionIds } }), session).lean();
    const divisionById = new Map(divisions.map((d) => [String(d._id), d]));

    const matchesByBracket = new Map<string, typeof decided>();
    for (const match of decided) {
      const key = String(match.bracketId);
      const list = matchesByBracket.get(key) ?? [];
      list.push(match);
      matchesByBracket.set(key, list);
    }

    // Per (user, scope): event scores + W/L from decided matches in that scope.
    type Bucket = { eventScores: number[]; matchSnippets: DecidedMatch[] };
    const buckets = new Map<string, Bucket>();

    const ensureBucket = (userId: string, scope: ReturnType<typeof scopeKey>) => {
      const key = `${userId}::${scopeId(scope)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { eventScores: [], matchSnippets: [] };
        buckets.set(key, bucket);
      }
      return { key, bucket, scope };
    };

    for (const bracket of brackets) {
      const division = divisionById.get(String(bracket.divisionId));
      if (!division) continue;
      const scope = scopeKey(division);
      const bracketMatches = matchesByBracket.get(String(bracket._id)) ?? [];
      const participantIds = (bracket.participantRegistrationIds ?? []).map(String).filter(Boolean);
      const scored = scoreBracketEvent({
        participantRegistrationIds: participantIds,
        roundsCount: bracket.roundsCount,
        matches: bracketMatches.map((m) => ({
          round: m.round,
          competitorARegistrationId: m.competitorARegistrationId ? String(m.competitorARegistrationId) : null,
          competitorBRegistrationId: m.competitorBRegistrationId ? String(m.competitorBRegistrationId) : null,
          winnerRegistrationId: m.winnerRegistrationId ? String(m.winnerRegistrationId) : null,
          status: m.status,
        })),
      });

      for (const row of scored) {
        const userId = userIdByRegistrationId.get(row.registrationId);
        if (!userId) continue;
        const { bucket } = ensureBucket(userId, scope);
        bucket.eventScores.push(row.points);
      }
    }

    // Wins/losses per scope from decided matches (registration → division → scope).
    for (const match of decided) {
      const division = divisionById.get(String(match.divisionId));
      if (!division) continue;
      const scope = scopeKey(division);
      const competitorUserIds = [match.competitorARegistrationId, match.competitorBRegistrationId]
        .filter(Boolean)
        .map((id) => userIdByRegistrationId.get(String(id)))
        .filter((id): id is string => Boolean(id));
      const winnerUserId = match.winnerRegistrationId
        ? userIdByRegistrationId.get(String(match.winnerRegistrationId)) ?? null
        : null;
      const snippet: DecidedMatch = { winnerUserId, competitorUserIds };
      for (const userId of competitorUserIds) {
        const { bucket } = ensureBucket(userId, scope);
        bucket.matchSnippets.push(snippet);
      }
    }

    const aggregateInputs: AggregateRankingInput[] = [];
    for (const [composite, bucket] of buckets) {
      const userId = composite.split("::")[0]!;
      const scopeParts = composite.split("::")[1]!.split("|");
      const scope = {
        gender: scopeParts[0] ?? "",
        weightBand: scopeParts[1] ?? "",
        experienceLevel: scopeParts[2] ?? "",
      };
      const record = computeRecord(userId, bucket.matchSnippets);
      aggregateInputs.push({
        userId,
        scope,
        eventScores: bucket.eventScores,
        wins: record.wins,
        losses: record.losses,
      });
    }

    const aggregated = aggregateScopedRankings(aggregateInputs);

    const existingVersion =
      (await bindSession(RankingRecord.findOne().sort({ calculationVersion: -1 }), session).lean())?.calculationVersion ??
      0;
    const newVersion = existingVersion + 1;
    const computedAt = new Date();

    for (const row of aggregated) {
      const current = await bindSession(
        RankingRecord.findOne({
          userId: row.userId,
          gender: row.gender,
          weightBand: row.weightBand,
          experienceLevel: row.experienceLevel,
        }),
        session
      );
      if (current && current.calculationVersion > existingVersion) {
        throw new ConflictError("Rankings were recalculated by someone else. Run the calculation again.");
      }

      const payload = {
        scope: "DIVISION_WEIGHT" as const,
        gender: row.gender,
        weightBand: row.weightBand,
        experienceLevel: row.experienceLevel,
        wins: row.wins,
        losses: row.losses,
        points: row.points,
        bestTwoPoints: row.bestTwoPoints,
        eventCount: row.eventCount,
        calculationVersion: newVersion,
        computedAt,
      };

      if (current) {
        Object.assign(current, payload);
        await current.save(sessionOpts(session));
      } else {
        await RankingRecord.create([{ userId: row.userId, ...payload }], { session });
      }
    }

    // Drop stale rows from older formulas / scopes no longer produced.
    const stale = await bindSession(RankingRecord.find({ calculationVersion: { $lt: newVersion } }), session);
    for (const doc of stale) {
      await doc.deleteOne(sessionOpts(session));
    }

    await writeAuditLog(
      {
        actorId,
        action: "RANKINGS_RECALCULATED",
        targetType: "RankingRecord",
        after: { calculationVersion: newVersion, fighterCount: aggregated.length },
      },
      session
    );

    return { calculationVersion: newVersion, fighterCount: aggregated.length };
  });
}

export async function listPublicRankings() {
  await connectDB();
  const records = await RankingRecord.find()
    .sort({ points: -1, bestTwoPoints: -1, wins: -1 })
    .lean();
  const profiles = await FighterProfile.find({ userId: { $in: records.map((r) => r.userId) } })
    .select("displayName slug userId")
    .lean();
  const profileByUserId = new Map(profiles.map((p) => [String(p.userId), p]));

  const sorted = [...records].sort((a, b) =>
    compareRankingRows(
      {
        points: a.points,
        bestTwoPoints: a.bestTwoPoints ?? bestTwoEventPoints([]),
        wins: a.wins,
        displayName: profileByUserId.get(String(a.userId))?.displayName,
        userId: String(a.userId),
      },
      {
        points: b.points,
        bestTwoPoints: b.bestTwoPoints ?? 0,
        wins: b.wins,
        displayName: profileByUserId.get(String(b.userId))?.displayName,
        userId: String(b.userId),
      }
    )
  );

  return sorted.map((r, i) => ({
    rank: i + 1,
    displayName: profileByUserId.get(String(r.userId))?.displayName ?? "Unknown fighter",
    slug: profileByUserId.get(String(r.userId))?.slug ?? null,
    gender: r.gender ?? "",
    weightBand: r.weightBand ?? "",
    experienceLevel: r.experienceLevel ?? "",
    wins: r.wins,
    losses: r.losses,
    points: r.points,
    bestTwoPoints: r.bestTwoPoints ?? 0,
    computedAt: r.computedAt,
  }));
}

export type RankingBoardEntry = {
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: "BEGINNER" | "INTERMEDIATE";
  displayName: string;
  slug: string;
  academy: string;
  hasPhoto: boolean;
  wins: number;
  losses: number;
  points: number;
  bestTwoPoints: number;
  superfightEligible: boolean;
};

/**
 * Public board source: one entry per confirmed registration, placed in the division the grappler
 * registered for. Wins, losses and points come from the scoped ranking record (zero until results exist).
 */
export async function listRankingBoardEntries(): Promise<RankingBoardEntry[]> {
  await connectDB();
  const registrations = await Registration.find({ status: "CONFIRMED" }).select("userId divisionId").lean();
  if (registrations.length === 0) return [];

  const userIds = [...new Set(registrations.map((row) => String(row.userId)))];
  const divisionIds = [...new Set(registrations.map((row) => String(row.divisionId)))];
  const [divisions, profiles, records] = await Promise.all([
    Division.find({ _id: { $in: divisionIds } }).select("gender weightBand experienceLevel").lean(),
    FighterProfile.find({ userId: { $in: userIds } }).select("userId displayName slug academy gym photoKey").lean(),
    RankingRecord.find({ userId: { $in: userIds } })
      .select("userId gender weightBand experienceLevel wins losses points bestTwoPoints")
      .lean(),
  ]);
  const divisionById = new Map(divisions.map((row) => [String(row._id), row]));
  const profileByUser = new Map(profiles.map((row) => [String(row.userId), row]));
  const recordByScope = new Map(
    records.map((row) => [
      `${String(row.userId)}::${scopeId({
        gender: row.gender ?? "",
        weightBand: row.weightBand ?? "",
        experienceLevel: row.experienceLevel ?? "",
      })}`,
      row,
    ])
  );

  type Draft = Omit<RankingBoardEntry, "superfightEligible">;
  const drafts: Draft[] = [];
  const seen = new Set<string>();

  for (const registration of registrations) {
    const division = divisionById.get(String(registration.divisionId));
    const profile = profileByUser.get(String(registration.userId));
    if (!division || !profile) continue;
    if (!division.gender || !division.weightBand || !division.experienceLevel) continue;
    const gender = division.gender as "MALE" | "FEMALE";
    const level = division.experienceLevel as "BEGINNER" | "INTERMEDIATE";
    const dedupeKey = `${registration.userId}::${gender}|${division.weightBand}|${level}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const record = recordByScope.get(dedupeKey);
    drafts.push({
      gender,
      weightBand: division.weightBand,
      level,
      displayName: profile.displayName?.trim() || "Grappler",
      slug: profile.slug || "",
      academy: profile.academy?.trim() || profile.gym?.trim() || "",
      hasPhoto: Boolean(profile.photoKey?.trim()),
      wins: record?.wins ?? 0,
      losses: record?.losses ?? 0,
      points: record?.points ?? 0,
      bestTwoPoints: record?.bestTwoPoints ?? 0,
    });
  }

  // Mark superfight eligibility per gender + weight + level class (min 8 athletes).
  const byClass = new Map<string, Draft[]>();
  for (const entry of drafts) {
    const key = `${entry.gender}|${entry.weightBand}|${entry.level}`;
    const list = byClass.get(key) ?? [];
    list.push(entry);
    byClass.set(key, list);
  }

  const entries: RankingBoardEntry[] = [];
  for (const group of byClass.values()) {
    const ranked = [...group].sort((a, b) =>
      compareRankingRows(
        { points: a.points, bestTwoPoints: a.bestTwoPoints, wins: a.wins, displayName: a.displayName },
        { points: b.points, bestTwoPoints: b.bestTwoPoints, wins: b.wins, displayName: b.displayName }
      )
    );
    const eligible = new Set(superfightEligibleIndices(ranked.length));
    ranked.forEach((entry, index) => {
      entries.push({ ...entry, superfightEligible: eligible.has(index) });
    });
  }

  return entries;
}
