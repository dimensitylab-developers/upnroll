import "server-only";
import { connectDB } from "@/server/db/connect";
import { assertAdmin, type Actor } from "@/server/auth/actor";
import { Division } from "@/server/models/Division";
import { Registration } from "@/server/models/Registration";
import { FighterProfile } from "@/server/models/FighterProfile";
import { RankingRecord } from "@/server/models/RankingRecord";
import { Bracket } from "@/server/models/Bracket";
import { Match, type MatchDoc } from "@/server/models/Match";
import { MatchScoreEvent } from "@/server/models/MatchScoreEvent";
import { OutboxJob } from "@/server/models/OutboxJob";
import { writeAuditLog } from "@/server/audit/log";
import { Event } from "@/server/models/Event";
import { buildBracket, shuffleDeterministic, type ByeAssignmentRecord } from "./bracketEngine";
import { buildFairBracketOrder } from "./fairBracketEngine";
import { buildRoundRobinSchedule } from "./roundRobinEngine";
import { matNumberForOrder } from "./tournamentRules";
import { NotFoundError, ConflictError, ValidationError } from "@/server/http/errors";
import { bindSession, isDuplicateKey, sessionOpts, withTransaction } from "@/server/db/transaction";
import { requireObjectId } from "@/server/validation/objectId";

type LeanMatch = MatchDoc & { _id: unknown };

export type BracketGenerationMode =
  | { type: "manual" }
  | { type: "random"; seed: number }
  | { type: "fair" };

export type GenerateBracketOptions = {
  format?: "SINGLE_ELIMINATION" | "ROUND_ROBIN";
  byePolicy?: "TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD";
};

export async function listEligibleParticipants(actor: Actor, divisionId: string) {
  assertAdmin(actor);
  await connectDB();
  const registrations = await Registration.find({ divisionId, status: "CONFIRMED" }).lean();
  const userIds = registrations.map((r) => r.userId);
  const profiles = await FighterProfile.find({ userId: { $in: userIds } })
    .select("displayName userId academy gym beltRank yearsTraining age careerWins")
    .lean();
  const profileByUserId = new Map(profiles.map((p) => [String(p.userId), p]));

  return registrations.map((r) => {
    const profile = profileByUserId.get(String(r.userId));
    return {
      registrationId: String(r._id),
      displayName: profile?.displayName ?? "Unknown fighter",
      academy: (profile?.academy?.trim() || profile?.gym?.trim() || "").trim(),
      beltRank: profile?.beltRank ?? "",
      yearsTraining: profile?.yearsTraining ?? 0,
      careerWins: profile?.careerWins ?? 0,
    };
  });
}

async function enrichMatches(matches: LeanMatch[]) {
  const registrationIds = [
    ...new Set(
      matches.flatMap((m) =>
        [m.competitorARegistrationId, m.competitorBRegistrationId, m.winnerRegistrationId]
          .filter(Boolean)
          .map(String)
      )
    ),
  ];
  const registrations = await Registration.find({ _id: { $in: registrationIds } }).lean();
  const userIds = registrations.map((r) => r.userId);
  const profiles = await FighterProfile.find({ userId: { $in: userIds } }).select("displayName userId").lean();
  const profileByUserId = new Map(profiles.map((p) => [String(p.userId), p]));
  const nameByRegistrationId = new Map(
    registrations.map((r) => [String(r._id), profileByUserId.get(String(r.userId))?.displayName ?? "Unknown fighter"])
  );

  return matches.map((m) => ({
    ...m,
    competitorAName: m.competitorARegistrationId ? nameByRegistrationId.get(String(m.competitorARegistrationId)) ?? null : null,
    competitorBName: m.competitorBRegistrationId ? nameByRegistrationId.get(String(m.competitorBRegistrationId)) ?? null : null,
    winnerName: m.winnerRegistrationId ? nameByRegistrationId.get(String(m.winnerRegistrationId)) ?? null : null,
  }));
}

export async function generateBracket(
  actor: Actor,
  divisionId: string,
  orderedRegistrationIds: string[],
  mode: BracketGenerationMode,
  options: GenerateBracketOptions = {}
) {
  assertAdmin(actor);
  requireObjectId(divisionId, "division");
  const dedupedIds = [...new Set(orderedRegistrationIds.filter(Boolean))];
  if (dedupedIds.length !== orderedRegistrationIds.length) {
    throw new ValidationError("Duplicate participants detected in bracket selection.");
  }
  for (const id of dedupedIds) requireObjectId(id, "registration");
  await connectDB();

  try {
    return await withTransaction(async (session) => {
      const division = await bindSession(Division.findById(divisionId), session);
      if (!division) throw new NotFoundError("Division not found.");

      const existing = await bindSession(Bracket.findOne({ divisionId }), session);
      if (existing && existing.status === "PUBLISHED") {
        throw new ConflictError(
          "This bracket is currently published. Unpublish it to draft first (allowed before any match starts or is scored) to regenerate."
        );
      }

      const eligible = await bindSession(
        Registration.find({
          _id: { $in: dedupedIds },
          divisionId,
          status: "CONFIRMED",
        }),
        session
      ).lean();
      if (eligible.length !== dedupedIds.length) {
        throw new ValidationError("One or more selected participants are not confirmed registrations for this division.");
      }

      const format = options.format ?? (division.tournamentFormat as "SINGLE_ELIMINATION" | "ROUND_ROBIN") ?? "SINGLE_ELIMINATION";
      const byePolicy = options.byePolicy ?? "TOP_SEED";
      const seed = mode.type === "random" ? mode.seed : 0;

      let orderedIds: string[] = dedupedIds;
      let seedingSummary: Record<string, unknown> = { mode: mode.type, format };

      if (mode.type === "random") {
        orderedIds = shuffleDeterministic(dedupedIds, seed);
      } else if (mode.type === "fair") {
        const userIds = eligible.map((r) => r.userId);
        const profiles = await bindSession(
          FighterProfile.find({ userId: { $in: userIds } })
            .select("userId displayName age weightDivision beltRank yearsTraining careerWins academy gym"),
          session
        ).lean();
        const rankings = await bindSession(
          RankingRecord.find({ userId: { $in: userIds } }).select("userId wins losses"),
          session
        ).lean();
        const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
        const recordByUser = new Map<string, { wins: number; losses: number }>();
        for (const row of rankings) {
          const key = String(row.userId);
          const prev = recordByUser.get(key) ?? { wins: 0, losses: 0 };
          recordByUser.set(key, { wins: prev.wins + row.wins, losses: prev.losses + row.losses });
        }

        const fairInputs = eligible.map((reg) => {
          const p = profileByUser.get(String(reg.userId));
          const rec = recordByUser.get(String(reg.userId));
          return {
            registrationId: String(reg._id),
            displayName: p?.displayName ?? "",
            age: p?.age ?? 0,
            weightKg: division.weightMaxKg ?? division.weightMinKg ?? null,
            beltRank: p?.beltRank ?? "",
            yearsTraining: p?.yearsTraining ?? 0,
            careerWins: p?.careerWins ?? 0,
            platformWins: rec?.wins ?? 0,
            platformLosses: rec?.losses ?? 0,
            gym: p?.academy?.trim() || p?.gym?.trim() || "",
          };
        });

        const fair = buildFairBracketOrder(fairInputs);
        orderedIds = fair.orderedRegistrationIds;
        seedingSummary = {
          mode: "fair",
          format,
          avoidedSameGymPairs: fair.avoidedSameGymPairs,
          unavoidableSameGymMatchups: fair.unavoidableSameGymMatchups,
        };
      }

      let roundsCount: number;
      let skeleton: ReturnType<typeof buildBracket>["matches"];
      let byeAssignments: ByeAssignmentRecord[];

      if (format === "ROUND_ROBIN") {
        const rr = buildRoundRobinSchedule(orderedIds);
        roundsCount = rr.roundsCount;
        skeleton = rr.matches;
        byeAssignments = rr.byeAssignments;
      } else {
        const ko = buildBracket(orderedIds);
        roundsCount = ko.roundsCount;
        skeleton = ko.matches;
        byeAssignments = ko.byeAssignments;
      }

      const event = await bindSession(Event.findById(division.eventId), session).lean();
      const matCount = event?.matCount ?? 1;

      const byeDocs = byeAssignments.map((b) => ({
        round: b.round,
        order: b.order,
        recipientRegistrationId: b.recipientRegistrationId,
        seedNumber: b.seedNumber,
        reason: b.reason,
      }));

      let bracket;
      if (existing) {
        await Match.deleteMany({ bracketId: existing._id }, sessionOpts(session));
        existing.format = format;
        existing.seed = seed;
        existing.participantRegistrationIds = orderedIds as unknown as typeof existing.participantRegistrationIds;
        existing.roundsCount = roundsCount;
        existing.version += 1;
        existing.status = "DRAFT";
        existing.byePolicy = byePolicy;
        existing.byeAssignments = byeDocs as unknown as typeof existing.byeAssignments;
        existing.byeApprovedBy = null;
        existing.byeApprovedAt = null;
        existing.seedingSummary = seedingSummary;
        bracket = await existing.save(sessionOpts(session));
      } else {
        const [created] = await Bracket.create(
          [
            {
              eventId: division.eventId,
              divisionId,
              format,
              seed,
              participantRegistrationIds: orderedIds,
              roundsCount,
              status: "DRAFT",
              version: 1,
              byePolicy,
              byeAssignments: byeDocs,
              seedingSummary,
            },
          ],
          { session }
        );
        bracket = created;
      }

      await Match.insertMany(
        skeleton.map((m) => ({
          eventId: division.eventId,
          divisionId,
          bracketId: bracket._id,
          round: m.round,
          order: m.order,
          competitorARegistrationId: m.competitorA,
          competitorBRegistrationId: m.competitorB,
          status: m.status,
          winnerRegistrationId: m.winner,
          resultMethod: m.status === "BYE" ? "BYE" : "",
          resultRecordedAt: m.status === "BYE" ? new Date() : null,
          mat: String(matNumberForOrder(m.order, matCount)),
        })),
        sessionOpts(session)
      );

      await writeAuditLog(
        {
          actorId: actor.userId,
          action: "BRACKET_GENERATED",
          targetType: "Bracket",
          targetId: String(bracket._id),
          after: {
            version: bracket.version,
            format,
            mode: mode.type,
            participantCount: orderedIds.length,
            byeCount: byeAssignments.length,
          },
        },
        session
      );

      return bracket;
    });
  } catch (err) {
    if (isDuplicateKey(err)) {
      throw new ConflictError("A bracket for this division already exists. Refresh and try again.");
    }
    throw err;
  }
}

/** Records explicit organiser review & approval of BYE allocations (Part 6). */
export async function approveBracketByes(actor: Actor, bracketId: string, byePolicy?: "TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD") {
  assertAdmin(actor);
  requireObjectId(bracketId, "bracket");
  await connectDB();

  const bracket = await Bracket.findById(bracketId);
  if (!bracket) throw new NotFoundError("Bracket not found.");
  if (byePolicy) bracket.byePolicy = byePolicy;
  bracket.byeApprovedBy = actor.userId as unknown as typeof bracket.byeApprovedBy;
  bracket.byeApprovedAt = new Date();
  await bracket.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: "BRACKET_BYES_APPROVED",
    targetType: "Bracket",
    targetId: bracketId,
    after: { byePolicy: bracket.byePolicy, byeCount: bracket.byeAssignments?.length ?? 0 },
  });

  return bracket;
}

export async function publishBracket(actor: Actor, bracketId: string) {
  assertAdmin(actor);
  await connectDB();

  const bracket = await withTransaction(async (session) => {
    const updated = await Bracket.findOneAndUpdate(
      { _id: bracketId, status: "DRAFT" },
      { status: "PUBLISHED" },
      { returnDocument: "after", session }
    );
    if (!updated) throw new ConflictError("Bracket not found, or it has already been published.");

    await writeAuditLog(
      { actorId: actor.userId, action: "BRACKET_PUBLISHED", targetType: "Bracket", targetId: bracketId },
      session
    );
    return updated;
  });

  // Reminders only after publish  never from draft edits. Jobs are durable outbox records.
  const { scheduleRemindersForPublishedBracket } = await import("./reminderService");
  await scheduleRemindersForPublishedBracket(bracketId);

  return bracket;
}

/** Pure guard check so unpublish safety rules can be verified independently. */
export function assertCanUnpublishBracket(
  matches: { status: string }[],
  scoreEventCount: number
) {
  const started = matches.some((m) => m.status === "LIVE" || m.status === "COMPLETED");
  if (started || scoreEventCount > 0) {
    throw new ConflictError(
      "Cannot unpublish this bracket because at least one match has already started, been scored, or finished."
    );
  }
}

/**
 * Guarded unpublish: returns a PUBLISHED bracket to DRAFT (hiding it from the public
 * without deleting existing matches) ONLY if zero matches have started or been scored.
 * Cancels pending reminder jobs so stale notifications are not dispatched while editing.
 */
export async function unpublishBracket(actor: Actor, bracketId: string, reason: string) {
  assertAdmin(actor);
  requireObjectId(bracketId, "bracket");
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new ValidationError("Enter a short reason for unpublishing this bracket (at least 3 characters).");
  }
  await connectDB();

  return withTransaction(async (session) => {
    const bracket = await bindSession(Bracket.findById(bracketId), session);
    if (!bracket) throw new NotFoundError("Bracket not found.");
    if (bracket.status !== "PUBLISHED") {
      throw new ConflictError("Only published brackets can be unpublished.");
    }

    const matches = await bindSession(
      Match.find({ bracketId: bracket._id }).select("_id status"),
      session
    ).lean();
    const matchIds = matches.map((m) => m._id);
    const scoreEventCount =
      matchIds.length > 0
        ? await bindSession(MatchScoreEvent.countDocuments({ matchId: { $in: matchIds } }), session)
        : 0;

    assertCanUnpublishBracket(matches, scoreEventCount);

    const updated = await Bracket.findOneAndUpdate(
      { _id: bracket._id, status: "PUBLISHED" },
      { $set: { status: "DRAFT" } },
      { returnDocument: "after", session }
    );
    if (!updated) throw new ConflictError("Bracket was already modified. Refresh and try again.");

    let cancelledReminders = 0;
    if (matchIds.length > 0) {
      const matchIdStrings = matchIds.map(String);
      const cancelRes = await OutboxJob.updateMany(
        {
          type: "MATCH_REMINDER",
          status: "PENDING",
          "payload.matchId": { $in: matchIdStrings },
        },
        { $set: { status: "CANCELLED" } },
        sessionOpts(session)
      );
      cancelledReminders = cancelRes.modifiedCount ?? 0;
    }

    await writeAuditLog(
      {
        actorId: actor.userId,
        action: "BRACKET_UNPUBLISHED",
        targetType: "Bracket",
        targetId: bracketId,
        before: { status: "PUBLISHED" },
        after: {
          status: "DRAFT",
          divisionId: String(updated.divisionId),
          version: updated.version,
          reason: cleanReason,
          cancelledReminders,
        },
      },
      session
    );

    return updated;
  });
}

export async function getBracketForDivision(actor: Actor, divisionId: string) {
  assertAdmin(actor);
  await connectDB();
  const bracket = await Bracket.findOne({ divisionId }).lean();
  if (!bracket) return null;
  const matches = await Match.find({ bracketId: bracket._id }).sort({ round: 1, order: 1 }).lean();
  return { bracket, matches: await enrichMatches(matches) };
}

export async function getPublishedBracketForDivision(divisionId: string) {
  await connectDB();
  const bracket = await Bracket.findOne({ divisionId, status: "PUBLISHED" }).lean();
  if (!bracket) throw new NotFoundError("No published bracket for this division.");
  const matches = await Match.find({ bracketId: bracket._id }).sort({ round: 1, order: 1 }).lean();
  return { bracket, matches: await enrichMatches(matches) };
}
