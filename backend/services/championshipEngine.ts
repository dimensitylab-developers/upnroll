import "server-only";
import { MIN_ATHLETES_FOR_MEDALS, MIN_ATHLETES_FOR_SUPERFIGHT, type Placement } from "./rankingEngine";

/**
 * Pure three-event championship engine covering Parts 2, 3, 8, 9, 10, and 11:
 * - Three-event championship point accumulation & full explanation trail
 * - Weight class lock across events (only unlocked on belt promotion)
 * - Belt promotion rules (before Event 2 vs after Event 2 / before Event 3)
 * - Strict 3-event Superfight qualification (>= 8 athletes in EACH of Events 1, 2, and 3)
 * - Show money (sum of registration fees paid) + organiser-configurable winner bonus
 * - Post-announcement promotion workflow (opponent accept/decline -> 3rd-ranked -> cancel)
 * - ₹5,000 event winner cash prize eligibility (separate from medals & Superfight)
 */

export const DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS = 500_000; // ₹5,000 in paise (configurable)
export const CHAMPIONSHIP_EVENT_COUNT = 3;

export type EventParticipationRecord = {
  eventId: string;
  eventName: string;
  eventNumber: 1 | 2 | 3;
  divisionId: string;
  gender: string;
  weightBand: string;
  experienceLevel: "BEGINNER" | "INTERMEDIATE";
  placement: Placement;
  rawPoints: number;
  divisionAthleteCount: number;
  /** Paid registration fee for this event in minor units (paise). */
  feePaidMinorUnits: number;
  /** True when the division was merged by organiser approval. */
  mergedDivision?: boolean;
  /** Explicit organiser override when merged division rules allow medals/prize. */
  organiserApprovedPrizeEligible?: boolean;
};

export type BeltPromotionRecord = {
  fromBelt: string;
  toBelt: string;
  fromLevel: "BEGINNER" | "INTERMEDIATE";
  toLevel: "BEGINNER" | "INTERMEDIATE";
  /**
   * Which championship event number the promotion takes effect before:
   * - 2 = Promoted before Event 2 (can pick new weight class, still eligible for Superfight)
   * - 3 = Promoted after Event 2 / before Event 3 (Event 3 optional, NO Superfight, can still win ₹5,000)
   * - 4 = Promoted after all 3 events / after Superfight announcement (triggers opponent agreement workflow)
   */
  effectiveEventNumber: 2 | 3 | 4;
  promotedAt: string;
  fromWeightBand?: string;
  toWeightBand?: string;
  note?: string;
};

export type PointBreakdownItem = {
  eventId: string;
  eventName: string;
  eventNumber: 1 | 2 | 3;
  divisionLabel: string;
  placement: Placement;
  rawPoints: number;
  creditedPoints: number;
  kind: "EVENT_RESULT" | "PROMOTION_CARRYOVER";
  reason: string;
};

export type AthleteChampionshipSummary = {
  userId: string;
  activeLevel: "BEGINNER" | "INTERMEDIATE";
  activeWeightBand: string;
  activeGender: string;
  /** Accumulated points in the athlete's current active division scope. */
  totalPoints: number;
  /** Points carried over from prior Beginner events at 1 pt / event played. */
  carriedPoints: number;
  /** Historical records preserved untouched by promotion. */
  historicalEvents: EventParticipationRecord[];
  /** Transparent audit trail explaining every point awarded or adjusted. */
  pointsBreakdown: PointBreakdownItem[];
  /** Whether promotion rules allow this athlete to qualify for the Superfight. */
  superfightEligibleByPromotion: boolean;
  superfightIneligibleReason: string | null;
  /** Whether Event 3 participation is optional (true if promoted after Event 2). */
  event3Optional: boolean;
  /** Whether the athlete is allowed to pick a new weight class. */
  canChangeWeightClass: boolean;
  /** Total entry fees paid across championship events played (show money basis). */
  totalFeesPaidMinorUnits: number;
};

/**
 * Evaluates a single athlete's 3-event championship points, historical record preservation,
 * promotion carryover (1 pt per event played), and Superfight eligibility (Parts 8 & 9).
 */
export function evaluateAthleteChampionship(input: {
  userId: string;
  events: EventParticipationRecord[];
  promotions: BeltPromotionRecord[];
}): AthleteChampionshipSummary {
  const sortedEvents = [...input.events].sort((a, b) => a.eventNumber - b.eventNumber);
  const sortedPromos = [...input.promotions].sort((a, b) => a.effectiveEventNumber - b.effectiveEventNumber);

  // Deduplicate by eventId so an athlete can never receive duplicate points for the same event.
  const seenEvents = new Set<string>();
  const uniqueEvents: EventParticipationRecord[] = [];
  for (const ev of sortedEvents) {
    if (seenEvents.has(ev.eventId)) continue;
    seenEvents.add(ev.eventId);
    uniqueEvents.push(ev);
  }

  const promotionToIntermediate = sortedPromos.find(
    (p) => p.fromLevel === "BEGINNER" && p.toLevel === "INTERMEDIATE"
  );

  const lastEvent = uniqueEvents[uniqueEvents.length - 1];
  const activeLevel: "BEGINNER" | "INTERMEDIATE" = promotionToIntermediate
    ? "INTERMEDIATE"
    : lastEvent?.experienceLevel ?? "BEGINNER";
  const activeWeightBand = promotionToIntermediate?.toWeightBand || lastEvent?.weightBand || "";
  const activeGender = lastEvent?.gender ?? "";

  const totalFeesPaidMinorUnits = uniqueEvents.reduce(
    (sum, ev) => sum + Math.max(0, Number(ev.feePaidMinorUnits ?? 0)),
    0
  );

  const pointsBreakdown: PointBreakdownItem[] = [];
  let carriedPoints = 0;
  let totalPoints = 0;

  if (!promotionToIntermediate) {
    // No promotion: standard accumulation in the same division/weight class.
    for (const ev of uniqueEvents) {
      const credited = ev.divisionAthleteCount >= MIN_ATHLETES_FOR_MEDALS ? ev.rawPoints : 0;
      totalPoints += credited;
      pointsBreakdown.push({
        eventId: ev.eventId,
        eventName: ev.eventName,
        eventNumber: ev.eventNumber,
        divisionLabel: `${ev.gender} ${ev.weightBand} · ${ev.experienceLevel}`,
        placement: ev.placement,
        rawPoints: ev.rawPoints,
        creditedPoints: credited,
        kind: "EVENT_RESULT",
        reason:
          ev.divisionAthleteCount >= MIN_ATHLETES_FOR_MEDALS
            ? `${ev.placement} in Event ${ev.eventNumber} (${ev.divisionAthleteCount} athletes).`
            : `Division had ${ev.divisionAthleteCount} athletes (< ${MIN_ATHLETES_FOR_MEDALS} minimum); no ranking points awarded.`,
      });
    }

    return {
      userId: input.userId,
      activeLevel,
      activeWeightBand,
      activeGender,
      totalPoints,
      carriedPoints: 0,
      historicalEvents: uniqueEvents,
      pointsBreakdown,
      superfightEligibleByPromotion: true,
      superfightIneligibleReason: null,
      event3Optional: false,
      canChangeWeightClass: false,
      totalFeesPaidMinorUnits,
    };
  }

  // Athlete WAS promoted from Beginner to Intermediate.
  const effective = promotionToIntermediate.effectiveEventNumber;

  for (const ev of uniqueEvents) {
    const label = `${ev.gender} ${ev.weightBand} · ${ev.experienceLevel}`;
    if (ev.eventNumber < effective && ev.experienceLevel === "BEGINNER") {
      // Carry forward ONLY 1 participation point per Beginner event played, regardless of original medal points.
      carriedPoints += 1;
      totalPoints += 1;
      pointsBreakdown.push({
        eventId: ev.eventId,
        eventName: ev.eventName,
        eventNumber: ev.eventNumber,
        divisionLabel: label,
        placement: ev.placement,
        rawPoints: ev.rawPoints,
        creditedPoints: 1,
        kind: "PROMOTION_CARRYOVER",
        reason: `Promoted before Event ${effective}: original Event ${ev.eventNumber} score (${ev.rawPoints} pts) converted to 1 participation point carried into Intermediate.`,
      });
    } else if (ev.eventNumber >= effective) {
      const credited = ev.divisionAthleteCount >= MIN_ATHLETES_FOR_MEDALS ? ev.rawPoints : 0;
      totalPoints += credited;
      pointsBreakdown.push({
        eventId: ev.eventId,
        eventName: ev.eventName,
        eventNumber: ev.eventNumber,
        divisionLabel: label,
        placement: ev.placement,
        rawPoints: ev.rawPoints,
        creditedPoints: credited,
        kind: "EVENT_RESULT",
        reason:
          ev.divisionAthleteCount >= MIN_ATHLETES_FOR_MEDALS
            ? `${ev.placement} in Event ${ev.eventNumber} (${ev.experienceLevel}, ${ev.divisionAthleteCount} athletes).`
            : `Division had ${ev.divisionAthleteCount} athletes (< ${MIN_ATHLETES_FOR_MEDALS} minimum); no ranking points awarded.`,
      });
    }
  }

  const promotedAfterEvent2 = effective === 3;
  return {
    userId: input.userId,
    activeLevel,
    activeWeightBand,
    activeGender,
    totalPoints,
    carriedPoints,
    historicalEvents: uniqueEvents,
    pointsBreakdown,
    superfightEligibleByPromotion: !promotedAfterEvent2,
    superfightIneligibleReason: promotedAfterEvent2
      ? "Promoted after Event 2: ineligible for Superfight in the current three-event series (Event 3 is optional and still eligible for the ₹5,000 event cash prize)."
      : null,
    event3Optional: promotedAfterEvent2,
    canChangeWeightClass: effective === 2 || promotedAfterEvent2,
    totalFeesPaidMinorUnits,
  };
}

/**
 * Validates whether an athlete can register in `targetWeightBand` for `targetEventNumber` (Part 3).
 * Athletes cannot change weight class between events unless they have an approved belt promotion.
 */
export function validateWeightClassChange(input: {
  priorWeightBand: string | null;
  priorEventNumber: number | null;
  targetWeightBand: string;
  targetEventNumber: number | null;
  promotions: BeltPromotionRecord[];
}): { allowed: boolean; reason?: string } {
  const prior = (input.priorWeightBand ?? "").trim();
  const target = input.targetWeightBand.trim();
  if (!prior || !target || prior === target) {
    return { allowed: true };
  }

  const targetNum = input.targetEventNumber ?? (input.priorEventNumber ? input.priorEventNumber + 1 : 2);
  const qualifyingPromo = input.promotions.find(
    (p) =>
      p.fromLevel === "BEGINNER" &&
      p.toLevel === "INTERMEDIATE" &&
      p.effectiveEventNumber <= targetNum &&
      (input.priorEventNumber === null || p.effectiveEventNumber > input.priorEventNumber)
  );

  if (qualifyingPromo) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: `Weight class is locked to ${prior} across events unless you are promoted to a new belt division.`,
  };
}

/**
 * Evaluates strict 3-event Superfight division eligibility (Part 10):
 * A weight class qualifies ONLY IF it has >= 8 athletes separately in Event 1, Event 2, AND Event 3.
 */
export type SuperfightDivisionEligibility = {
  eligible: boolean;
  eventCounts: { event1: number; event2: number; event3: number };
  missingEvents: number[];
  underMinimumEvents: number[];
  reason: string;
};

export function evaluateSuperfightDivisionEligibility(counts: {
  event1: number;
  event2: number;
  event3: number;
}): SuperfightDivisionEligibility {
  const entries: Array<[1 | 2 | 3, number]> = [
    [1, Math.max(0, counts.event1)],
    [2, Math.max(0, counts.event2)],
    [3, Math.max(0, counts.event3)],
  ];
  const missingEvents = entries.filter(([, c]) => c === 0).map(([n]) => n);
  const underMinimumEvents = entries.filter(([, c]) => c > 0 && c < MIN_ATHLETES_FOR_SUPERFIGHT).map(([n]) => n);
  const eligible = entries.every(([, c]) => c >= MIN_ATHLETES_FOR_SUPERFIGHT);

  let reason = `Qualified: at least ${MIN_ATHLETES_FOR_SUPERFIGHT} athletes competed in all three events (${counts.event1} / ${counts.event2} / ${counts.event3}).`;
  if (!eligible) {
    const parts: string[] = [];
    if (underMinimumEvents.length > 0) {
      parts.push(`Event(s) ${underMinimumEvents.join(", ")} had fewer than ${MIN_ATHLETES_FOR_SUPERFIGHT} athletes`);
    }
    if (missingEvents.length > 0) {
      parts.push(`Event(s) ${missingEvents.join(", ")} not yet completed or had 0 athletes`);
    }
    reason = `Not eligible for Superfight: ${parts.join("; ")} (counts: E1=${counts.event1}, E2=${counts.event2}, E3=${counts.event3}).`;
  }

  return {
    eligible,
    eventCounts: { event1: counts.event1, event2: counts.event2, event3: counts.event3 },
    missingEvents,
    underMinimumEvents,
    reason,
  };
}

export type PostAnnouncementSuperfightState = {
  promotedAthleteUserId: string;
  promotedAthleteShowMoneyMinorUnits: number;
  originalOpponentUserId: string;
  originalOpponentShowMoneyMinorUnits: number;
  thirdRankedUserId: string | null;
  thirdRankedShowMoneyMinorUnits: number;
  opponentResponse: "PENDING" | "ACCEPTED" | "DECLINED";
  thirdRankedResponse: "NOT_OFFERED" | "PENDING" | "ACCEPTED" | "DECLINED" | "UNAVAILABLE";
  /** Organiser-configurable winner bonus in minor units (null when not yet configured). */
  configuredWinnerBonusMinorUnits: number | null;
};

export type PostAnnouncementSuperfightResolution = {
  status: "PENDING_OPPONENT" | "CONFIRMED" | "OFFERED_TO_THIRD" | "CONFIRMED_WITH_REPLACEMENT" | "CANCELLED";
  activeOpponentUserId: string | null;
  payouts: Array<{ userId: string; showMoneyMinorUnits: number }>;
  bonusAwarded: boolean;
  winnerBonusMinorUnits: number | null;
  summary: string;
};

/**
 * Resolves the post-announcement belt-promotion Superfight rule (Part 10):
 * 1. Original opponent must agree.
 * 2. If declined, offer to 3rd-ranked athlete.
 * 3. If nobody agrees, cancel the Superfight — ONLY promoted athlete receives show money, NO bonus.
 */
export function resolvePostAnnouncementSuperfight(
  state: PostAnnouncementSuperfightState
): PostAnnouncementSuperfightResolution {
  if (state.opponentResponse === "PENDING") {
    return {
      status: "PENDING_OPPONENT",
      activeOpponentUserId: state.originalOpponentUserId,
      payouts: [],
      bonusAwarded: false,
      winnerBonusMinorUnits: state.configuredWinnerBonusMinorUnits,
      summary: "Waiting for the original Superfight opponent to accept or decline the bout against the promoted athlete.",
    };
  }

  if (state.opponentResponse === "ACCEPTED") {
    return {
      status: "CONFIRMED",
      activeOpponentUserId: state.originalOpponentUserId,
      payouts: [
        { userId: state.promotedAthleteUserId, showMoneyMinorUnits: state.promotedAthleteShowMoneyMinorUnits },
        { userId: state.originalOpponentUserId, showMoneyMinorUnits: state.originalOpponentShowMoneyMinorUnits },
      ],
      bonusAwarded: true,
      winnerBonusMinorUnits: state.configuredWinnerBonusMinorUnits,
      summary: "Original opponent agreed. Both athletes receive show money and the winner earns the configured bonus.",
    };
  }

  // Original opponent declined -> check 3rd-ranked athlete.
  if (state.thirdRankedUserId && state.thirdRankedResponse === "ACCEPTED") {
    return {
      status: "CONFIRMED_WITH_REPLACEMENT",
      activeOpponentUserId: state.thirdRankedUserId,
      payouts: [
        { userId: state.promotedAthleteUserId, showMoneyMinorUnits: state.promotedAthleteShowMoneyMinorUnits },
        { userId: state.thirdRankedUserId, showMoneyMinorUnits: state.thirdRankedShowMoneyMinorUnits },
      ],
      bonusAwarded: true,
      winnerBonusMinorUnits: state.configuredWinnerBonusMinorUnits,
      summary: "Original opponent declined; 3rd-ranked athlete accepted. Both receive show money and winner earns the configured bonus.",
    };
  }

  if (
    state.thirdRankedUserId &&
    (state.thirdRankedResponse === "NOT_OFFERED" || state.thirdRankedResponse === "PENDING")
  ) {
    return {
      status: "OFFERED_TO_THIRD",
      activeOpponentUserId: state.thirdRankedUserId,
      payouts: [],
      bonusAwarded: false,
      winnerBonusMinorUnits: state.configuredWinnerBonusMinorUnits,
      summary: "Original opponent declined. Superfight offered to the 3rd-ranked athlete awaiting confirmation.",
    };
  }

  // Nobody agreed -> cancelled; ONLY promoted athlete offered show money, NO bonus.
  return {
    status: "CANCELLED",
    activeOpponentUserId: null,
    payouts: [
      { userId: state.promotedAthleteUserId, showMoneyMinorUnits: state.promotedAthleteShowMoneyMinorUnits },
    ],
    bonusAwarded: false,
    winnerBonusMinorUnits: 0,
    summary:
      "Superfight cancelled because no opponent agreed. Only the promoted athlete is offered show money; no winner bonus is awarded.",
  };
}

/**
 * Evaluates ₹5,000 event winner cash prize eligibility separately from medals & Superfight (Part 11).
 * Never auto-marks payable without verifying >= 4 athletes (or explicit merged-division approval) and admin approval.
 */
export function evaluateEventCashPrize(input: {
  placement: Placement;
  divisionAthleteCount: number;
  mergedDivisionApproved?: boolean;
  organiserApprovedPayout?: boolean;
  configuredPrizeMinorUnits?: number;
}): {
  eligible: boolean;
  status: "INELIGIBLE" | "PENDING_APPROVAL" | "APPROVED";
  amountMinorUnits: number;
  reason: string;
} {
  const prizeAmount = input.configuredPrizeMinorUnits ?? DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS;
  if (input.placement !== "GOLD") {
    return {
      eligible: false,
      status: "INELIGIBLE",
      amountMinorUnits: 0,
      reason: "Only the weight class winner (Gold) is eligible for the event cash prize.",
    };
  }

  const meetsSize = input.divisionAthleteCount >= MIN_ATHLETES_FOR_MEDALS || Boolean(input.mergedDivisionApproved);
  if (!meetsSize) {
    return {
      eligible: false,
      status: "INELIGIBLE",
      amountMinorUnits: 0,
      reason: `Division had ${input.divisionAthleteCount} athletes (minimum ${MIN_ATHLETES_FOR_MEDALS} required for the ₹5,000 cash prize).`,
    };
  }

  if (!input.organiserApprovedPayout) {
    return {
      eligible: true,
      status: "PENDING_APPROVAL",
      amountMinorUnits: prizeAmount,
      reason: "Eligible for ₹5,000 event prize — awaiting organiser verification and payout approval.",
    };
  }

  return {
    eligible: true,
    status: "APPROVED",
    amountMinorUnits: prizeAmount,
    reason: "Eligible and approved by organiser for event cash prize payout.",
  };
}
