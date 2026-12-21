import "server-only";
import { connectDB } from "@/server/db/connect";
import { assertAdmin, type Actor } from "@/server/auth/actor";
import { Match } from "@/server/models/Match";
import { Registration } from "@/server/models/Registration";
import { RankingRecord } from "@/server/models/RankingRecord";
import { FighterProfile } from "@/server/models/FighterProfile";
import { Division } from "@/server/models/Division";
import { Bracket } from "@/server/models/Bracket";
import { Event } from "@/server/models/Event";
import { EventPrizeRecord } from "@/server/models/EventPrizeRecord";
import { writeAuditLog } from "@/server/audit/log";
import {
  aggregateScopedRankings,
  bestTwoEventPoints,
  compareRankingRows,
  computeRecord,
  MIN_ATHLETES_FOR_MEDALS,
  placementPointsFor,
  scoreBracketEvent,
  superfightEligibleIndices,
  type AggregateRankingInput,
  type DecidedMatch,
  type Placement,
} from "./rankingEngine";
import { computeRoundRobinStandings } from "./roundRobinEngine";
import {
  DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS,
  evaluateAthleteChampionship,
  evaluateEventCashPrize,
  evaluateSuperfightDivisionEligibility,
  type BeltPromotionRecord,
  type EventParticipationRecord,
  type SuperfightDivisionEligibility,
} from "./championshipEngine";
import { bindSession, sessionOpts, withTransaction } from "@/server/db/transaction";
import { ConflictError } from "@/server/http/errors";
import { canonicalizeWeightBandForGender, weightBandQueryValues } from "./divisionTaxonomy";

function scopeKey(division: { gender?: string | null; weightBand?: string | null; experienceLevel?: string | null }) {
  const gender = (division.gender ?? "").trim();
  return {
    gender,
    weightBand: canonicalizeWeightBandForGender(gender, division.weightBand),
    experienceLevel: (division.experienceLevel ?? "").trim(),
  };
}

function scopeId(scope: { gender: string; weightBand: string; experienceLevel: string }) {
  return `${scope.gender}|${scope.weightBand}|${scope.experienceLevel}`;
}

async function ensureRankingIndexes() {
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

function scoreRoundRobinBracket(input: {
  participantRegistrationIds: string[];
  matches: Array<{
    competitorARegistrationId: string | null;
    competitorBRegistrationId: string | null;
    winnerRegistrationId: string | null;
    status: string;
    resultMethod?: string;
    scoreA?: number;
    scoreB?: number;
  }>;
}) {
  const realMatches = input.matches.filter((m) => m.status !== "BYE");
  // Award event placements only once every scheduled fixture is completed.
  if (realMatches.length === 0 || realMatches.some((m) => m.status !== "COMPLETED")) {
    return [];
  }
  const standings = computeRoundRobinStandings(input.participantRegistrationIds, realMatches);
  const athleteCount = standings.length;
  return standings.map((row) => {
    let placement: Placement = "PARTICIPATED";
    if (row.rank === 1) placement = "GOLD";
    else if (row.rank === 2) placement = "SILVER";
    else if (row.rank === 3) placement = "BRONZE";
    return {
      registrationId: row.registrationId,
      placement,
      points: placementPointsFor(placement, athleteCount),
      bronzePlace: row.rank === 3 ? (3 as const) : null,
      prizeEligible: placement === "GOLD" && athleteCount >= MIN_ATHLETES_FOR_MEDALS,
    };
  });
}

async function recalculateRankingsInTransaction(actorId: string) {
  return withTransaction(async (session) => {
    // MongoDB replica-set transactions disallow concurrent commands on the same ClientSession
    // (code 117 ConflictingOperationInProgress); run transactional reads sequentially.
    const brackets = await bindSession(Bracket.find({}), session).lean();
    const allMatches = await bindSession(Match.find({}), session).lean();
    const decided = allMatches.filter((m) => m.status === "COMPLETED" || m.status === "BYE");
    const allRegistrations = await bindSession(Registration.find({}), session)
      .select("userId eventId divisionId feeSnapshot")
      .lean();

    const regById = new Map(allRegistrations.map((r) => [String(r._id), r]));
    const userIdByRegistrationId = new Map(allRegistrations.map((r) => [String(r._id), String(r.userId)]));

    const divisionIds = [
      ...new Set([
        ...brackets.map((b) => String(b.divisionId)),
        ...allRegistrations.map((r) => String(r.divisionId)),
      ]),
    ];
    const eventIds = [
      ...new Set([
        ...brackets.map((b) => String(b.eventId)),
        ...allRegistrations.map((r) => String(r.eventId)),
      ]),
    ];
    const userIds = [...new Set(allRegistrations.map((r) => String(r.userId)))];

    const divisions = divisionIds.length
      ? await bindSession(Division.find({ _id: { $in: divisionIds } }), session).lean()
      : [];
    const events = eventIds.length
      ? await bindSession(Event.find({ _id: { $in: eventIds } }), session)
          .select("name eventNumber seriesKey eventPrizeMinorUnits startDate")
          .lean()
      : [];
    const profiles = userIds.length
      ? await bindSession(FighterProfile.find({ userId: { $in: userIds } }), session)
          .select("userId promotionHistory")
          .lean()
      : [];

    const divisionById = new Map(divisions.map((d) => [String(d._id), d]));
    const eventById = new Map(events.map((e) => [String(e._id), e]));
    const promosByUser = new Map<string, BeltPromotionRecord[]>();
    for (const p of profiles) {
      const list: BeltPromotionRecord[] = (p.promotionHistory ?? []).map((item) => ({
        fromBelt: item.fromBelt,
        toBelt: item.toBelt,
        fromLevel: item.fromLevel as "BEGINNER" | "INTERMEDIATE",
        toLevel: item.toLevel as "BEGINNER" | "INTERMEDIATE",
        effectiveEventNumber: item.effectiveEventNumber as 2 | 3 | 4,
        promotedAt: item.promotedAt ? new Date(item.promotedAt).toISOString() : new Date().toISOString(),
        fromWeightBand: item.fromWeightBand ?? "",
        toWeightBand: item.toWeightBand ?? "",
        note: item.note ?? "",
      }));
      promosByUser.set(String(p.userId), list);
    }

    // Assign deterministic event numbers (1..3) by eventNumber field or chronological order fallback.
    const sortedEvents = [...events].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    );
    const eventNumberById = new Map<string, 1 | 2 | 3>();
    sortedEvents.forEach((ev, idx) => {
      const explicit = ev.eventNumber;
      const num = explicit === 1 || explicit === 2 || explicit === 3 ? explicit : ((Math.min(3, idx + 1)) as 1 | 2 | 3);
      eventNumberById.set(String(ev._id), num);
    });

    const matchesByBracket = new Map<string, typeof allMatches>();
    for (const match of allMatches) {
      const key = String(match.bracketId);
      const list = matchesByBracket.get(key) ?? [];
      list.push(match);
      matchesByBracket.set(key, list);
    }

    type Bucket = {
      eventScores: number[];
      matchSnippets: DecidedMatch[];
      eventParticipations: EventParticipationRecord[];
    };
    const buckets = new Map<string, Bucket>();

    const ensureBucket = (userId: string, scope: ReturnType<typeof scopeKey>) => {
      const key = `${userId}::${scopeId(scope)}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { eventScores: [], matchSnippets: [], eventParticipations: [] };
        buckets.set(key, bucket);
      }
      return { key, bucket, scope };
    };

    const prizeOps: Parameters<typeof EventPrizeRecord.bulkWrite>[0] = [];
    const userParticipations = new Map<string, EventParticipationRecord[]>();

    for (const bracket of brackets) {
      const division = divisionById.get(String(bracket.divisionId));
      if (!division) continue;
      const scope = scopeKey(division);
      const bracketMatches = matchesByBracket.get(String(bracket._id)) ?? [];
      const participantIds = (bracket.participantRegistrationIds ?? []).map(String).filter(Boolean);
      const mappedMatches = bracketMatches.map((m) => ({
        round: m.round,
        competitorARegistrationId: m.competitorARegistrationId ? String(m.competitorARegistrationId) : null,
        competitorBRegistrationId: m.competitorBRegistrationId ? String(m.competitorBRegistrationId) : null,
        winnerRegistrationId: m.winnerRegistrationId ? String(m.winnerRegistrationId) : null,
        status: m.status,
        resultMethod: m.resultMethod ?? "",
        scoreA: m.scoreA ?? 0,
        scoreB: m.scoreB ?? 0,
        durationSeconds: m.durationSeconds ?? null,
      }));

      const scored =
        bracket.format === "ROUND_ROBIN"
          ? scoreRoundRobinBracket({ participantRegistrationIds: participantIds, matches: mappedMatches })
          : scoreBracketEvent({
              participantRegistrationIds: participantIds,
              roundsCount: bracket.roundsCount,
              matches: mappedMatches,
            });

      const event = eventById.get(String(bracket.eventId));
      const eventNum = eventNumberById.get(String(bracket.eventId)) ?? 1;
      const athleteCount = participantIds.length;
      const mergedApproved = Boolean(division.mergeApprovedAt && (division.mergedFromDivisionIds?.length ?? 0) > 0);
      const configuredPrize = event?.eventPrizeMinorUnits ?? DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS;

      for (const row of scored) {
        const userId = userIdByRegistrationId.get(row.registrationId);
        if (!userId) continue;
        const reg = regById.get(row.registrationId);
        const feePaid = reg?.feeSnapshot?.amountMinorUnits ?? 0;

        const participation: EventParticipationRecord = {
          eventId: String(bracket.eventId),
          eventName: event?.name ?? "Event",
          eventNumber: eventNum,
          divisionId: String(division._id),
          gender: scope.gender,
          weightBand: scope.weightBand,
          experienceLevel: (scope.experienceLevel === "INTERMEDIATE" ? "INTERMEDIATE" : "BEGINNER"),
          placement: row.placement,
          rawPoints: row.points,
          divisionAthleteCount: athleteCount,
          feePaidMinorUnits: feePaid,
          mergedDivision: mergedApproved,
        };

        const allForUser = userParticipations.get(userId) ?? [];
        allForUser.push(participation);
        userParticipations.set(userId, allForUser);

        const { bucket } = ensureBucket(userId, scope);
        bucket.eventScores.push(row.points);
        bucket.eventParticipations.push(participation);

        // Track ₹5,000 cash prize eligibility for Gold winners separately (never auto-marks PAID/APPROVED).
        if (row.placement === "GOLD") {
          const prizeEval = evaluateEventCashPrize({
            placement: "GOLD",
            divisionAthleteCount: athleteCount,
            mergedDivisionApproved: mergedApproved,
            organiserApprovedPayout: false,
            configuredPrizeMinorUnits: configuredPrize,
          });
          prizeOps.push({
            updateOne: {
              filter: { eventId: bracket.eventId, divisionId: division._id },
              update: {
                $set: {
                  winnerUserId: userId,
                  winnerRegistrationId: row.registrationId,
                  divisionAthleteCount: athleteCount,
                  amountMinorUnits: prizeEval.amountMinorUnits,
                  eligible: prizeEval.eligible,
                  reason: prizeEval.reason,
                },
                $setOnInsert: {
                  status: prizeEval.status,
                },
              },
              upsert: true,
            },
          });
        }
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

    // Apply belt promotion carryover (1 pt per prior Beginner event) into promoted Intermediate scope.
    const promoMetaByUserScope = new Map<
      string,
      {
        carriedPoints: number;
        superfightEligibleByPromotion: boolean;
        superfightIneligibleReason: string;
        totalFeesPaidMinorUnits: number;
        pointsBreakdown: unknown[];
      }
    >();

    for (const [userId, evs] of userParticipations) {
      const promos = promosByUser.get(userId) ?? [];
      const summary = evaluateAthleteChampionship({ userId, events: evs, promotions: promos });
      if (promos.length > 0 && summary.activeLevel === "INTERMEDIATE" && summary.activeGender && summary.activeWeightBand) {
        const activeScope = {
          gender: summary.activeGender,
          weightBand: summary.activeWeightBand,
          experienceLevel: "INTERMEDIATE",
        };
        const { key, bucket } = ensureBucket(userId, activeScope);
        // Add 1 participation point per Beginner event played before promotion.
        if (summary.carriedPoints > 0) {
          for (let i = 0; i < summary.carriedPoints; i++) {
            bucket.eventScores.push(1);
          }
        }
        promoMetaByUserScope.set(key, {
          carriedPoints: summary.carriedPoints,
          superfightEligibleByPromotion: summary.superfightEligibleByPromotion,
          superfightIneligibleReason: summary.superfightIneligibleReason ?? "",
          totalFeesPaidMinorUnits: summary.totalFeesPaidMinorUnits,
          pointsBreakdown: summary.pointsBreakdown,
        });
      } else if (summary.activeGender && summary.activeWeightBand) {
        const key = `${userId}::${scopeId({
          gender: summary.activeGender,
          weightBand: summary.activeWeightBand,
          experienceLevel: summary.activeLevel,
        })}`;
        promoMetaByUserScope.set(key, {
          carriedPoints: 0,
          superfightEligibleByPromotion: true,
          superfightIneligibleReason: "",
          totalFeesPaidMinorUnits: summary.totalFeesPaidMinorUnits,
          pointsBreakdown: summary.pointsBreakdown,
        });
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

    const existingRecords = await bindSession(
      RankingRecord.find({}).select("userId gender weightBand experienceLevel calculationVersion"),
      session
    ).lean();
    for (const current of existingRecords) {
      if (current.calculationVersion > existingVersion) {
        throw new ConflictError("Rankings were recalculated by someone else. Run the calculation again.");
      }
    }

    if (aggregated.length > 0) {
      await RankingRecord.bulkWrite(
        aggregated.map((row) => {
          const compositeKey = `${row.userId}::${scopeId(row)}`;
          const meta = promoMetaByUserScope.get(compositeKey);
          return {
            updateOne: {
              filter: {
                userId: row.userId,
                gender: row.gender,
                weightBand: row.weightBand,
                experienceLevel: row.experienceLevel,
              },
              update: {
                $set: {
                  scope: "DIVISION_WEIGHT" as const,
                  gender: row.gender,
                  weightBand: row.weightBand,
                  experienceLevel: row.experienceLevel,
                  wins: row.wins,
                  losses: row.losses,
                  points: row.points,
                  bestTwoPoints: row.bestTwoPoints,
                  eventCount: row.eventCount,
                  carriedPoints: meta?.carriedPoints ?? 0,
                  superfightEligibleByPromotion: meta?.superfightEligibleByPromotion ?? true,
                  superfightIneligibleReason: meta?.superfightIneligibleReason ?? "",
                  totalFeesPaidMinorUnits: meta?.totalFeesPaidMinorUnits ?? 0,
                  pointsBreakdown: meta?.pointsBreakdown ?? [],
                  calculationVersion: newVersion,
                  computedAt,
                },
                $setOnInsert: {
                  userId: row.userId,
                },
              },
              upsert: true,
            },
          };
        }),
        { session, ordered: false }
      );
    }

    if (prizeOps.length > 0) {
      await EventPrizeRecord.bulkWrite(prizeOps, { session, ordered: false });
    }

    // Drop stale rows from older formulas / scopes no longer produced.
    await RankingRecord.deleteMany({ calculationVersion: { $lt: newVersion } }, sessionOpts(session));

    await writeAuditLog(
      {
        actorId,
        action: "RANKINGS_RECALCULATED",
        targetType: "RankingRecord",
        after: { calculationVersion: newVersion, fighterCount: aggregated.length, prizeRecordsSynced: prizeOps.length },
      },
      session
    );

    return { calculationVersion: newVersion, fighterCount: aggregated.length };
  });
}

export async function listPublicRankings(options?: { page?: number; pageSize?: number }) {
  await connectDB();
  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const pageSize = options?.pageSize ? Math.min(100, Math.max(1, Math.floor(options.pageSize))) : null;

  const query = RankingRecord.find().sort({ points: -1, bestTwoPoints: -1, wins: -1 });
  const records = await (pageSize ? query.skip((page - 1) * pageSize).limit(pageSize) : query).lean();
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

  const offset = pageSize ? (page - 1) * pageSize : 0;
  return sorted.map((r, i) => ({
    rank: offset + i + 1,
    userId: String(r.userId),
    displayName: profileByUserId.get(String(r.userId))?.displayName ?? "Unknown fighter",
    slug: profileByUserId.get(String(r.userId))?.slug ?? null,
    gender: r.gender ?? "",
    weightBand: r.weightBand ?? "",
    experienceLevel: r.experienceLevel ?? "",
    wins: r.wins,
    losses: r.losses,
    points: r.points,
    bestTwoPoints: r.bestTwoPoints ?? 0,
    carriedPoints: r.carriedPoints ?? 0,
    superfightEligibleByPromotion: r.superfightEligibleByPromotion !== false,
    superfightIneligibleReason: r.superfightIneligibleReason ?? "",
    totalFeesPaidMinorUnits: r.totalFeesPaidMinorUnits ?? 0,
    pointsBreakdown: Array.isArray(r.pointsBreakdown) ? r.pointsBreakdown : [],
    computedAt: r.computedAt,
  }));
}

export type RankingBoardEntry = {
  rank: number;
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
  carriedPoints?: number;
  superfightEligible: boolean;
  superfightStatusNote?: string;
};

export type DivisionRankingBoardPage = {
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: "BEGINNER" | "INTERMEDIATE";
  totalAthletes: number;
  ranked: boolean;
  superfightDivisionStatus: SuperfightDivisionEligibility;
  entries: RankingBoardEntry[];
  hasMore: boolean;
};

export type RankingsBoardPageResponse = {
  level: "BEGINNER" | "INTERMEDIATE";
  page: number;
  pageSize: number;
  totalEntriesInLevel: number;
  divisions: DivisionRankingBoardPage[];
};

const DEFAULT_BOARD_PAGE_SIZE = 25;
const MAX_BOARD_PAGE_SIZE = 50;

/**
 * Server-side paginated public rankings loader (Part 12 Issue B).
 * Loads only the requested division level & slices each division to `pageSize` (default 25)
 * while maintaining exact global ranks across pages and strict 3-event >=8 Superfight checks.
 */
export async function listRankingBoardPage(options: {
  level: "BEGINNER" | "INTERMEDIATE";
  gender?: "MALE" | "FEMALE";
  weightBand?: string;
  page?: number;
  pageSize?: number;
  search?: string;
}): Promise<RankingsBoardPageResponse> {
  await connectDB();

  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.min(MAX_BOARD_PAGE_SIZE, Math.max(1, Math.floor(options.pageSize ?? DEFAULT_BOARD_PAGE_SIZE)));
  const searchNorm = (options.search ?? "").trim().toLowerCase();

  const divFilter: Record<string, unknown> = { experienceLevel: options.level };
  if (options.gender) divFilter.gender = options.gender;
  if (options.weightBand) {
    const allowed = weightBandQueryValues(options.gender, options.weightBand);
    divFilter.weightBand = allowed.length === 1 ? allowed[0] : { $in: allowed };
  }

  const divisions = await Division.find(divFilter)
    .select("_id eventId gender weightBand experienceLevel")
    .lean();

  if (divisions.length === 0) {
    return { level: options.level, page, pageSize, totalEntriesInLevel: 0, divisions: [] };
  }

  const divisionIds = divisions.map((d) => d._id);
  const eventIds = [...new Set(divisions.map((d) => String(d.eventId)))];

  const [registrations, events] = await Promise.all([
    Registration.find({ status: "CONFIRMED", divisionId: { $in: divisionIds } })
      .select("userId divisionId eventId")
      .lean(),
    Event.find({ _id: { $in: eventIds } }).select("_id eventNumber startDate").lean(),
  ]);

  if (registrations.length === 0) {
    return { level: options.level, page, pageSize, totalEntriesInLevel: 0, divisions: [] };
  }

  // Track distinct athlete counts per (gender|weightBand|level, eventNumber) for strict 3-event >= 8 Superfight rule.
  const sortedEvents = [...events].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  const eventNumById = new Map<string, 1 | 2 | 3>();
  sortedEvents.forEach((ev, idx) => {
    const n = ev.eventNumber === 1 || ev.eventNumber === 2 || ev.eventNumber === 3 ? ev.eventNumber : ((Math.min(3, idx + 1)) as 1 | 2 | 3);
    eventNumById.set(String(ev._id), n);
  });

  const divisionById = new Map(divisions.map((d) => [String(d._id), d]));
  const eventAthletesByClass = new Map<string, { e1: Set<string>; e2: Set<string>; e3: Set<string> }>();

  const userIds = [...new Set(registrations.map((r) => String(r.userId)))];

  const [profiles, records] = await Promise.all([
    FighterProfile.find({ userId: { $in: userIds } })
      .select("userId displayName slug academy gym photoKey")
      .lean(),
    RankingRecord.find({ userId: { $in: userIds }, experienceLevel: options.level })
      .select("userId gender weightBand experienceLevel wins losses points bestTwoPoints carriedPoints superfightEligibleByPromotion superfightIneligibleReason")
      .lean(),
  ]);

  const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
  const recordByScope = new Map(
    records.map((r) => [
      `${String(r.userId)}::${scopeId(scopeKey(r))}`,
      r,
    ])
  );

  type Draft = Omit<RankingBoardEntry, "rank" | "superfightEligible"> & {
    eligibleByPromotion: boolean;
    promotionReason: string;
  };
  const byClass = new Map<string, Draft[]>();
  const seenUserInClass = new Set<string>();

  for (const reg of registrations) {
    const div = divisionById.get(String(reg.divisionId));
    const prof = profileByUser.get(String(reg.userId));
    if (!div || !prof || !div.gender || !div.weightBand || !div.experienceLevel) continue;
    const gender = div.gender as "MALE" | "FEMALE";
    const level = div.experienceLevel as "BEGINNER" | "INTERMEDIATE";
    const canonicalBand = canonicalizeWeightBandForGender(gender, div.weightBand);
    const classKey = `${gender}|${canonicalBand}|${level}`;

    // Track per-event athlete counts for strict 3-event Superfight rule.
    let perEv = eventAthletesByClass.get(classKey);
    if (!perEv) {
      perEv = { e1: new Set(), e2: new Set(), e3: new Set() };
      eventAthletesByClass.set(classKey, perEv);
    }
    const evNum = eventNumById.get(String(reg.eventId)) ?? 1;
    if (evNum === 1) perEv.e1.add(String(reg.userId));
    else if (evNum === 2) perEv.e2.add(String(reg.userId));
    else perEv.e3.add(String(reg.userId));

    const dedupeKey = `${String(reg.userId)}::${classKey}`;
    if (seenUserInClass.has(dedupeKey)) continue;
    seenUserInClass.add(dedupeKey);

    const record = recordByScope.get(dedupeKey);
    const list = byClass.get(classKey) ?? [];
    list.push({
      gender,
      weightBand: canonicalBand,
      level,
      displayName: prof.displayName?.trim() || "Grappler",
      slug: prof.slug || "",
      academy: prof.academy?.trim() || prof.gym?.trim() || "",
      hasPhoto: Boolean(prof.photoKey?.trim()),
      wins: record?.wins ?? 0,
      losses: record?.losses ?? 0,
      points: record?.points ?? 0,
      bestTwoPoints: record?.bestTwoPoints ?? 0,
      carriedPoints: record?.carriedPoints ?? 0,
      eligibleByPromotion: record?.superfightEligibleByPromotion !== false,
      promotionReason: record?.superfightIneligibleReason ?? "",
    });
    byClass.set(classKey, list);
  }

  let totalEntriesInLevel = 0;
  const divisionPages: DivisionRankingBoardPage[] = [];

  for (const [classKey, group] of byClass.entries()) {
    const [gender, weightBand, level] = classKey.split("|") as ["MALE" | "FEMALE", string, "BEGINNER" | "INTERMEDIATE"];
    const anyRanked = group.some((entry) => entry.wins + entry.losses > 0 || entry.points > 0);
    const sorted = [...group].sort((a, b) =>
      anyRanked
        ? compareRankingRows(
            { points: a.points, bestTwoPoints: a.bestTwoPoints, wins: a.wins, displayName: a.displayName },
            { points: b.points, bestTwoPoints: b.bestTwoPoints, wins: b.wins, displayName: b.displayName }
          )
        : a.displayName.localeCompare(b.displayName)
    );

    const counts = eventAthletesByClass.get(classKey) ?? { e1: new Set(), e2: new Set(), e3: new Set() };
    const sfDivStatus = evaluateSuperfightDivisionEligibility({
      event1: counts.e1.size,
      event2: counts.e2.size,
      event3: counts.e3.size,
    });

    // Strict 3-event Superfight: top 2 promotion-eligible athletes when E1>=8, E2>=8, E3>=8.
    // When <3 events exist so far, keep single-event provisional indicator only if all 3 are not yet held?
    // Per Part 10: ONLY mark superfightEligible=true when strict 3-event rule passes (and athlete isn't promotion-disqualified).
    const qualifiedIndices = new Set<number>();
    if (sfDivStatus.eligible) {
      for (let idx = 0; idx < sorted.length && qualifiedIndices.size < 2; idx++) {
        if (sorted[idx]!.eligibleByPromotion) qualifiedIndices.add(idx);
      }
    }

    const withGlobalRanks: RankingBoardEntry[] = sorted.map((entry, idx) => ({
      rank: idx + 1,
      gender: entry.gender,
      weightBand: entry.weightBand,
      level: entry.level,
      displayName: entry.displayName,
      slug: entry.slug,
      academy: entry.academy,
      hasPhoto: entry.hasPhoto,
      wins: entry.wins,
      losses: entry.losses,
      points: entry.points,
      bestTwoPoints: entry.bestTwoPoints,
      carriedPoints: entry.carriedPoints,
      superfightEligible: qualifiedIndices.has(idx),
      superfightStatusNote: !entry.eligibleByPromotion
        ? entry.promotionReason || "Ineligible (promoted after Event 2)"
        : qualifiedIndices.has(idx)
          ? "Superfight qualified"
          : undefined,
    }));

    const filtered = searchNorm
      ? withGlobalRanks.filter(
          (row) =>
            row.displayName.toLowerCase().includes(searchNorm) ||
            row.academy.toLowerCase().includes(searchNorm)
        )
      : withGlobalRanks;

    totalEntriesInLevel += filtered.length;
    const start = (page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    divisionPages.push({
      gender,
      weightBand,
      level,
      totalAthletes: filtered.length,
      ranked: anyRanked,
      superfightDivisionStatus: sfDivStatus,
      entries: slice,
      hasMore: start + slice.length < filtered.length,
    });
  }

  return {
    level: options.level,
    page,
    pageSize,
    totalEntriesInLevel,
    divisions: divisionPages,
  };
}

/**
 * Legacy unpaginated loader preserved for backward compatibility with existing callers/scripts.
 * Public /rankings page and API use `listRankingBoardPage` to avoid downloading all 1,200 users.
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
      `${String(row.userId)}::${scopeId(scopeKey(row))}`,
      row,
    ])
  );

  type Draft = Omit<RankingBoardEntry, "rank" | "superfightEligible">;
  const drafts: Draft[] = [];
  const seen = new Set<string>();

  for (const registration of registrations) {
    const division = divisionById.get(String(registration.divisionId));
    const profile = profileByUser.get(String(registration.userId));
    if (!division || !profile) continue;
    if (!division.gender || !division.weightBand || !division.experienceLevel) continue;
    const gender = division.gender as "MALE" | "FEMALE";
    const level = division.experienceLevel as "BEGINNER" | "INTERMEDIATE";
    const canonicalBand = canonicalizeWeightBandForGender(gender, division.weightBand);
    const dedupeKey = `${registration.userId}::${gender}|${canonicalBand}|${level}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const record = recordByScope.get(dedupeKey);
    drafts.push({
      gender,
      weightBand: canonicalBand,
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
      entries.push({ ...entry, rank: index + 1, superfightEligible: eligible.has(index) });
    });
  }

  return entries;
}
