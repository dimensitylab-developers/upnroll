import "server-only";
import { connectDB } from "@/server/db/connect";
import { assertAdmin, type Actor } from "@/server/auth/actor";
import { FighterProfile } from "@/server/models/FighterProfile";
import { Division } from "@/server/models/Division";
import { Registration } from "@/server/models/Registration";
import { Bracket } from "@/server/models/Bracket";
import { Event } from "@/server/models/Event";
import { SuperfightOffer } from "@/server/models/SuperfightOffer";
import { EventPrizeRecord } from "@/server/models/EventPrizeRecord";
import { writeAuditLog } from "@/server/audit/log";
import { canonicalizeWeightBandForGender, isValidWeightBandForGender } from "./divisionTaxonomy";
import { NotFoundError, ConflictError, ValidationError } from "@/server/http/errors";
import { requireObjectId } from "@/server/validation/objectId";
import { bindSession, sessionOpts, withTransaction } from "@/server/db/transaction";
import {
  evaluateSuperfightDivisionEligibility,
  resolvePostAnnouncementSuperfight,
} from "./championshipEngine";
import { MIN_ATHLETES_FOR_MEDALS } from "./rankingEngine";

/**
 * Records an organiser-verified belt promotion for an athlete (Part 9).
 * Updates belt rank, records promotionHistory, unlocks weight class change when before Event 2,
 * and writes an immutable audit log entry.
 */
export async function recordAthletePromotion(
  actor: Actor,
  input: {
    userId: string;
    toBelt: "Blue" | "Purple";
    effectiveEventNumber: 2 | 3 | 4;
    toWeightBand?: string;
    note?: string;
  }
) {
  assertAdmin(actor);
  requireObjectId(input.userId, "user");
  await connectDB();

  const profile = await FighterProfile.findOne({ userId: input.userId });
  if (!profile) throw new NotFoundError("Grappler profile not found.");

  const fromBelt = profile.beltRank || "White";
  const fromLevel = fromBelt === "White" ? "BEGINNER" : "INTERMEDIATE";
  const toLevel = "INTERMEDIATE" as const;
  const fromWeightBand = profile.lockedWeightBand || profile.weightDivision || "";
  const requestedWeightBand = input.toWeightBand?.trim()
    ? canonicalizeWeightBandForGender(profile.gender, input.toWeightBand.trim())
    : "";
  if (requestedWeightBand && profile.gender && !isValidWeightBandForGender(profile.gender, requestedWeightBand)) {
    throw new ValidationError(`Weight class "${requestedWeightBand}" is not valid for ${profile.gender} divisions.`);
  }
  const toWeightBand = requestedWeightBand || fromWeightBand;

  profile.beltRank = input.toBelt;
  if (requestedWeightBand && (input.effectiveEventNumber === 2 || input.effectiveEventNumber === 3)) {
    profile.lockedWeightBand = requestedWeightBand;
    profile.weightDivision = requestedWeightBand;
  }

  profile.promotionHistory.push({
    fromBelt,
    toBelt: input.toBelt,
    fromLevel,
    toLevel,
    effectiveEventNumber: input.effectiveEventNumber,
    fromWeightBand,
    toWeightBand,
    promotedAt: new Date(),
    note: input.note?.trim() ?? "",
    recordedBy: actor.userId as unknown as (typeof profile.promotionHistory)[number]["recordedBy"],
  });

  if (toWeightBand && toWeightBand !== fromWeightBand) {
    profile.weightClassHistory.push({
      eventId: null,
      eventNumber: input.effectiveEventNumber,
      weightBand: toWeightBand,
      experienceLevel: toLevel,
      reason: `Belt promotion (${fromBelt} -> ${input.toBelt}) before Event ${input.effectiveEventNumber}`,
      recordedAt: new Date(),
    });
  }

  await profile.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: "ATHLETE_BELT_PROMOTED",
    targetType: "FighterProfile",
    targetId: String(profile._id),
    before: { beltRank: fromBelt, lockedWeightBand: fromWeightBand },
    after: {
      beltRank: input.toBelt,
      effectiveEventNumber: input.effectiveEventNumber,
      toWeightBand,
      note: input.note?.trim() ?? "",
    },
  });

  return profile;
}

/**
 * Organiser-approved division merge when a division has fewer than 4 athletes (Parts 3 & 11).
 * Never automatic — requires explicit source, target, and documented rule adjustments.
 */
export async function mergeDivisionsForAdmin(
  actor: Actor,
  input: {
    sourceDivisionId: string;
    targetDivisionId: string;
    mergeRuleNotes: string;
  }
) {
  assertAdmin(actor);
  requireObjectId(input.sourceDivisionId, "source division");
  requireObjectId(input.targetDivisionId, "target division");
  if (input.sourceDivisionId === input.targetDivisionId) {
    throw new ValidationError("Select two different divisions to merge.");
  }
  if (!input.mergeRuleNotes.trim()) {
    throw new ValidationError("Enter the agreed rule adjustments or reason for merging these divisions.");
  }

  await connectDB();

  return withTransaction(async (session) => {
    const source = await bindSession(Division.findById(input.sourceDivisionId), session);
    const target = await bindSession(Division.findById(input.targetDivisionId), session);
    if (!source || !target) throw new NotFoundError("Division not found.");
    if (String(source.eventId) !== String(target.eventId)) {
      throw new ValidationError("Divisions can only be merged within the same event.");
    }

    const sourceBracket = await bindSession(Bracket.findOne({ divisionId: source._id }), session).lean();
    if (sourceBracket && sourceBracket.status === "PUBLISHED") {
      throw new ConflictError("Cannot merge a division that already has a published bracket.");
    }
    const targetBracket = await bindSession(Bracket.findOne({ divisionId: target._id }), session).lean();
    if (targetBracket && targetBracket.status === "PUBLISHED") {
      throw new ConflictError("Cannot merge into a division that already has a published bracket.");
    }

    const activeRegs = await bindSession(
      Registration.find({
        divisionId: source._id,
        status: { $in: ["AWAITING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED"] },
      }),
      session
    );

    if (activeRegs.length >= MIN_ATHLETES_FOR_MEDALS) {
      throw new ConflictError(
        `Source division already has ${activeRegs.length} athletes (minimum ${MIN_ATHLETES_FOR_MEDALS} met); merging is only for divisions with fewer than ${MIN_ATHLETES_FOR_MEDALS} athletes.`
      );
    }

    const now = new Date();
    const targetActiveCount = await bindSession(
      Registration.countDocuments({
        divisionId: target._id,
        status: { $in: ["AWAITING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED"] },
      }),
      session
    );

    const neededCapacity = targetActiveCount + activeRegs.length;
    if (target.capacity < neededCapacity) {
      target.capacity = neededCapacity;
    }

    for (const reg of activeRegs) {
      reg.divisionId = target._id as unknown as typeof reg.divisionId;
      await reg.save(sessionOpts(session));
    }

    source.filledCount = 0;
    source.mergedIntoDivisionId = target._id as unknown as typeof source.mergedIntoDivisionId;
    source.mergeRuleNotes = input.mergeRuleNotes.trim();
    source.mergeApprovedBy = actor.userId as unknown as typeof source.mergeApprovedBy;
    source.mergeApprovedAt = now;
    await source.save(sessionOpts(session));

    target.filledCount = neededCapacity;
    const prevMerged = (target.mergedFromDivisionIds ?? []).map(String);
    if (!prevMerged.includes(String(source._id))) {
      target.mergedFromDivisionIds.push(source._id as unknown as (typeof target.mergedFromDivisionIds)[number]);
    }
    target.mergeRuleNotes = input.mergeRuleNotes.trim();
    target.mergeApprovedBy = actor.userId as unknown as typeof target.mergeApprovedBy;
    target.mergeApprovedAt = now;
    await target.save(sessionOpts(session));

    await writeAuditLog(
      {
        actorId: actor.userId,
        action: "DIVISIONS_MERGED",
        targetType: "Division",
        targetId: String(target._id),
        before: { sourceDivisionId: String(source._id), movedRegistrations: activeRegs.length },
        after: { targetDivisionId: String(target._id), mergeRuleNotes: input.mergeRuleNotes.trim() },
      },
      session
    );

    return { movedRegistrations: activeRegs.length, targetDivisionId: String(target._id) };
  });
}

/** Updates a division's tournament format (Single Elimination vs Round Robin) before bracket publish. */
export async function updateDivisionFormat(
  actor: Actor,
  divisionId: string,
  tournamentFormat: "SINGLE_ELIMINATION" | "ROUND_ROBIN"
) {
  assertAdmin(actor);
  requireObjectId(divisionId, "division");
  await connectDB();

  const existingBracket = await Bracket.findOne({ divisionId, status: "PUBLISHED" }).lean();
  if (existingBracket) {
    throw new ConflictError("Cannot change tournament format after the bracket is published.");
  }
  const division = await Division.findById(divisionId);
  if (!division) throw new NotFoundError("Division not found.");
  division.tournamentFormat = tournamentFormat;
  await division.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: "DIVISION_FORMAT_UPDATED",
    targetType: "Division",
    targetId: divisionId,
    after: { tournamentFormat },
  });
  return division;
}

/**
 * Records or updates the organiser workflow for a Superfight offer involving a promoted athlete (Part 10).
 */
export async function upsertSuperfightOffer(
  actor: Actor,
  input: {
    seriesKey?: string;
    gender: string;
    weightBand: string;
    experienceLevel: string;
    promotedAthleteUserId: string;
    originalOpponentUserId: string;
    thirdRankedUserId?: string | null;
    opponentResponse: "PENDING" | "ACCEPTED" | "DECLINED";
    thirdRankedResponse: "NOT_OFFERED" | "PENDING" | "ACCEPTED" | "DECLINED" | "UNAVAILABLE";
    promotedShowMoneyMinorUnits: number;
    opponentShowMoneyMinorUnits: number;
    thirdRankedShowMoneyMinorUnits?: number;
    configuredWinnerBonusMinorUnits: number | null;
    notes?: string;
  }
) {
  assertAdmin(actor);
  requireObjectId(input.promotedAthleteUserId, "promoted athlete");
  requireObjectId(input.originalOpponentUserId, "opponent");
  if (input.thirdRankedUserId) requireObjectId(input.thirdRankedUserId, "third-ranked athlete");
  await connectDB();

  const resolution = resolvePostAnnouncementSuperfight({
    promotedAthleteUserId: input.promotedAthleteUserId,
    promotedAthleteShowMoneyMinorUnits: input.promotedShowMoneyMinorUnits,
    originalOpponentUserId: input.originalOpponentUserId,
    originalOpponentShowMoneyMinorUnits: input.opponentShowMoneyMinorUnits,
    thirdRankedUserId: input.thirdRankedUserId ?? null,
    thirdRankedShowMoneyMinorUnits: input.thirdRankedShowMoneyMinorUnits ?? 0,
    opponentResponse: input.opponentResponse,
    thirdRankedResponse: input.thirdRankedResponse,
    configuredWinnerBonusMinorUnits: input.configuredWinnerBonusMinorUnits,
  });

  const seriesKey = (input.seriesKey ?? "default").trim() || "default";
  const offer = await SuperfightOffer.findOneAndUpdate(
    {
      seriesKey,
      gender: input.gender,
      weightBand: input.weightBand,
      experienceLevel: input.experienceLevel,
    },
    {
      $set: {
        promotedAthleteUserId: input.promotedAthleteUserId,
        originalOpponentUserId: input.originalOpponentUserId,
        thirdRankedUserId: input.thirdRankedUserId || null,
        opponentResponse: input.opponentResponse,
        thirdRankedResponse: input.thirdRankedResponse,
        promotedShowMoneyMinorUnits: input.promotedShowMoneyMinorUnits,
        opponentShowMoneyMinorUnits: input.opponentShowMoneyMinorUnits,
        thirdRankedShowMoneyMinorUnits: input.thirdRankedShowMoneyMinorUnits ?? 0,
        configuredWinnerBonusMinorUnits: resolution.winnerBonusMinorUnits,
        status: resolution.status,
        bonusAwarded: resolution.bonusAwarded,
        notes: input.notes?.trim() ?? "",
        updatedBy: actor.userId,
      },
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  await writeAuditLog({
    actorId: actor.userId,
    action: "SUPERFIGHT_OFFER_UPDATED",
    targetType: "SuperfightOffer",
    targetId: String(offer?._id ?? ""),
    after: {
      scope: `${input.gender}|${input.weightBand}|${input.experienceLevel}`,
      status: resolution.status,
      bonusAwarded: resolution.bonusAwarded,
      payouts: resolution.payouts,
    },
  });

  return { offer, resolution };
}

/** Organiser approval / payout status update for ₹5,000 event cash prize records (Part 11). */
export async function updateEventPrizeStatus(
  actor: Actor,
  prizeId: string,
  status: "APPROVED" | "PAID" | "INELIGIBLE",
  reason?: string
) {
  assertAdmin(actor);
  requireObjectId(prizeId, "prize record");
  await connectDB();

  const record = await EventPrizeRecord.findById(prizeId);
  if (!record) throw new NotFoundError("Prize record not found.");
  if ((status === "APPROVED" || status === "PAID") && !record.eligible) {
    throw new ConflictError("Cannot approve or pay an ineligible cash prize (requires >= 4 athletes or approved merge).");
  }

  record.status = status;
  if (reason?.trim()) record.reason = reason.trim();
  if (status === "APPROVED") {
    record.approvedBy = actor.userId as unknown as typeof record.approvedBy;
    record.approvedAt = new Date();
  } else if (status === "PAID") {
    record.approvedBy = record.approvedBy ?? (actor.userId as unknown as typeof record.approvedBy);
    record.approvedAt = record.approvedAt ?? new Date();
    record.paidAt = new Date();
  }
  await record.save();

  await writeAuditLog({
    actorId: actor.userId,
    action: "EVENT_PRIZE_STATUS_UPDATED",
    targetType: "EventPrizeRecord",
    targetId: prizeId,
    after: { status, amountMinorUnits: record.amountMinorUnits },
  });
  return record;
}

/** Admin overview for /admin/rankings: 3-event Superfight division matrix + ₹5,000 cash prizes + offers. */
export async function getChampionshipOverviewForAdmin(actor: Actor) {
  assertAdmin(actor);
  await connectDB();

  const [events, divisions, confirmedRegs, prizes, offers] = await Promise.all([
    Event.find({}).select("_id name eventNumber seriesKey startDate superfightBonusMinorUnits").sort({ startDate: 1 }).lean(),
    Division.find({}).select("_id eventId name gender weightBand experienceLevel").lean(),
    Registration.find({ status: "CONFIRMED" }).select("userId divisionId eventId").lean(),
    EventPrizeRecord.find({}).sort({ createdAt: -1 }).lean(),
    SuperfightOffer.find({}).sort({ updatedAt: -1 }).lean(),
  ]);

  const eventNumById = new Map<string, 1 | 2 | 3>();
  const eventNameById = new Map<string, string>();
  events.forEach((ev, idx) => {
    const n = ev.eventNumber === 1 || ev.eventNumber === 2 || ev.eventNumber === 3 ? ev.eventNumber : ((Math.min(3, idx + 1)) as 1 | 2 | 3);
    eventNumById.set(String(ev._id), n);
    eventNameById.set(String(ev._id), ev.name);
  });

  const divisionById = new Map(divisions.map((d) => [String(d._id), d]));
  const countsByClass = new Map<string, { e1: Set<string>; e2: Set<string>; e3: Set<string> }>();

  for (const reg of confirmedRegs) {
    const div = divisionById.get(String(reg.divisionId));
    if (!div?.gender || !div.weightBand || !div.experienceLevel) continue;
    const key = `${div.gender}|${div.weightBand}|${div.experienceLevel}`;
    let bucket = countsByClass.get(key);
    if (!bucket) {
      bucket = { e1: new Set(), e2: new Set(), e3: new Set() };
      countsByClass.set(key, bucket);
    }
    const evNum = eventNumById.get(String(reg.eventId)) ?? 1;
    if (evNum === 1) bucket.e1.add(String(reg.userId));
    else if (evNum === 2) bucket.e2.add(String(reg.userId));
    else bucket.e3.add(String(reg.userId));
  }

  const superfightMatrix = [...countsByClass.entries()]
    .map(([key, bucket]) => {
      const [gender, weightBand, experienceLevel] = key.split("|") as [string, string, string];
      const evaluation = evaluateSuperfightDivisionEligibility({
        event1: bucket.e1.size,
        event2: bucket.e2.size,
        event3: bucket.e3.size,
      });
      return { gender, weightBand, experienceLevel, ...evaluation };
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.gender.localeCompare(b.gender) || a.weightBand.localeCompare(b.weightBand));

  const prizeUserIds = [...new Set(prizes.map((p) => String(p.winnerUserId)))];
  const prizeProfiles = prizeUserIds.length
    ? await FighterProfile.find({ userId: { $in: prizeUserIds } }).select("userId displayName").lean()
    : [];
  const nameByUser = new Map(prizeProfiles.map((p) => [String(p.userId), p.displayName]));

  return {
    superfightMatrix,
    prizes: prizes.map((p) => ({
      id: String(p._id),
      eventName: eventNameById.get(String(p.eventId)) ?? "Event",
      divisionName: divisionById.get(String(p.divisionId))?.name ?? "Division",
      winnerName: nameByUser.get(String(p.winnerUserId)) ?? "Unknown",
      divisionAthleteCount: p.divisionAthleteCount,
      amountMinorUnits: p.amountMinorUnits,
      eligible: p.eligible,
      status: p.status,
      reason: p.reason,
    })),
    offers: offers.map((o) => ({
      id: String(o._id),
      scope: `${o.gender} ${o.weightBand} · ${o.experienceLevel}`,
      status: o.status,
      opponentResponse: o.opponentResponse,
      thirdRankedResponse: o.thirdRankedResponse,
      bonusAwarded: o.bonusAwarded,
      configuredWinnerBonusMinorUnits: o.configuredWinnerBonusMinorUnits,
      notes: o.notes,
    })),
  };
}
