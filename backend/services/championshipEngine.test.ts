import { describe, it, expect } from "vitest";
import {
  DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS,
  evaluateAthleteChampionship,
  evaluateEventCashPrize,
  evaluateSuperfightDivisionEligibility,
  resolvePostAnnouncementSuperfight,
  validateWeightClassChange,
} from "./championshipEngine";
import { rankBronzeMedallists, scoreBracketEvent } from "./rankingEngine";

describe("Bronze 3rd vs 4th tiebreakers (Part 7)", () => {
  it("awards 2 points to both semi-final losers and ranks 3rd vs 4th in strict tiebreaker order", () => {
    // 1. Submission win beats higher total match points
    const subWinsTest = scoreBracketEvent({
      participantRegistrationIds: ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"],
      roundsCount: 3,
      matches: [
        // Quarter-finals
        { round: 0, competitorARegistrationId: "r1", competitorBRegistrationId: "r8", winnerRegistrationId: "r1", status: "COMPLETED", resultMethod: "Points", scoreA: 4, scoreB: 0 },
        { round: 0, competitorARegistrationId: "r4", competitorBRegistrationId: "r5", winnerRegistrationId: "r4", status: "COMPLETED", resultMethod: "Points", scoreA: 12, scoreB: 0 },
        { round: 0, competitorARegistrationId: "r2", competitorBRegistrationId: "r7", winnerRegistrationId: "r2", status: "COMPLETED", resultMethod: "Points", scoreA: 4, scoreB: 0 },
        { round: 0, competitorARegistrationId: "r3", competitorBRegistrationId: "r6", winnerRegistrationId: "r3", status: "COMPLETED", resultMethod: "Submission", scoreA: 2, scoreB: 0 },
        // Semi-finals: r4 loses to r1, r3 loses to r2
        { round: 1, competitorARegistrationId: "r1", competitorBRegistrationId: "r4", winnerRegistrationId: "r1", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 4, durationSeconds: 360 },
        { round: 1, competitorARegistrationId: "r2", competitorBRegistrationId: "r3", winnerRegistrationId: "r2", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 0, durationSeconds: 180 },
        // Final
        { round: 2, competitorARegistrationId: "r1", competitorBRegistrationId: "r2", winnerRegistrationId: "r1", status: "COMPLETED", resultMethod: "Points", scoreA: 4, scoreB: 2 },
      ],
    });

    const r3 = subWinsTest.find((s) => s.registrationId === "r3");
    const r4 = subWinsTest.find((s) => s.registrationId === "r4");
    expect(r3?.placement).toBe("BRONZE");
    expect(r4?.placement).toBe("BRONZE");
    // Both ALWAYS earn 2 ranking points!
    expect(r3?.points).toBe(2);
    expect(r4?.points).toBe(2);
    // r3 had 1 submission victory -> places 3rd ahead of r4 (even though r4 had 16 total match pts)
    expect(r3?.bronzePlace).toBe(3);
    expect(r4?.bronzePlace).toBe(4);
  });

  it("falls through total points -> semi-final points -> duration lasted -> higher seed", () => {
    const baseParticipants = ["r1", "r2", "r3", "r4"];
    // Tied on submissions (0 each), total points (4 each), semi-final points (4 each) -> duration breaks tie!
    const byDuration = rankBronzeMedallists(["r2", "r4"], {
      participantRegistrationIds: baseParticipants,
      roundsCount: 2,
      matches: [
        { round: 0, competitorARegistrationId: "r1", competitorBRegistrationId: "r2", winnerRegistrationId: "r1", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 4, durationSeconds: 200 },
        { round: 0, competitorARegistrationId: "r3", competitorBRegistrationId: "r4", winnerRegistrationId: "r3", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 4, durationSeconds: 340 },
      ],
    });
    expect(byDuration.get("r4")).toBe(3);
    expect(byDuration.get("r2")).toBe(4);

    // Tied on everything including duration -> higher seed (r2 is seed #2 vs r4 seed #4) takes 3rd!
    const bySeed = rankBronzeMedallists(["r2", "r4"], {
      participantRegistrationIds: baseParticipants,
      roundsCount: 2,
      matches: [
        { round: 0, competitorARegistrationId: "r1", competitorBRegistrationId: "r2", winnerRegistrationId: "r1", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 4, durationSeconds: 360 },
        { round: 0, competitorARegistrationId: "r3", competitorBRegistrationId: "r4", winnerRegistrationId: "r3", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 4, durationSeconds: 360 },
      ],
    });
    expect(bySeed.get("r2")).toBe(3);
    expect(bySeed.get("r4")).toBe(4);
  });
});

describe("Belt Promotion & Weight Class Lock (Parts 3 & 9)", () => {
  it("carries 1 point per event played when promoted before Event 2, allows new weight class & Superfight", () => {
    const summary = evaluateAthleteChampionship({
      userId: "u1",
      events: [
        {
          eventId: "e1",
          eventName: "Event 1",
          eventNumber: 1,
          divisionId: "d1",
          gender: "MALE",
          weightBand: "65-75",
          experienceLevel: "BEGINNER",
          placement: "GOLD",
          rawPoints: 5,
          divisionAthleteCount: 10,
          feePaidMinorUnits: 150_000,
        },
        {
          eventId: "e2",
          eventName: "Event 2",
          eventNumber: 2,
          divisionId: "d2",
          gender: "MALE",
          weightBand: "75-85",
          experienceLevel: "INTERMEDIATE",
          placement: "SILVER",
          rawPoints: 3,
          divisionAthleteCount: 9,
          feePaidMinorUnits: 150_000,
        },
      ],
      promotions: [
        {
          fromBelt: "White",
          toBelt: "Blue",
          fromLevel: "BEGINNER",
          toLevel: "INTERMEDIATE",
          effectiveEventNumber: 2,
          promotedAt: "2026-12-01T00:00:00Z",
          fromWeightBand: "65-75",
          toWeightBand: "75-85",
        },
      ],
    });

    expect(summary.carriedPoints).toBe(1); // Event 1 Gold (5) collapsed to 1 carried point
    expect(summary.totalPoints).toBe(4); // 1 carried + 3 Silver in Event 2
    expect(summary.superfightEligibleByPromotion).toBe(true);
    expect(summary.canChangeWeightClass).toBe(true);
    expect(summary.event3Optional).toBe(false);
    expect(summary.historicalEvents[0]?.rawPoints).toBe(5); // historical record preserved!
    expect(summary.totalFeesPaidMinorUnits).toBe(300_000);
  });

  it("blocks Superfight and makes Event 3 optional when promoted after Event 2, while preserving Event 3 ₹5,000 prize", () => {
    const summary = evaluateAthleteChampionship({
      userId: "u2",
      events: [
        { eventId: "e1", eventName: "Event 1", eventNumber: 1, divisionId: "d1", gender: "MALE", weightBand: "65-75", experienceLevel: "BEGINNER", placement: "GOLD", rawPoints: 5, divisionAthleteCount: 10, feePaidMinorUnits: 150_000 },
        { eventId: "e2", eventName: "Event 2", eventNumber: 2, divisionId: "d2", gender: "MALE", weightBand: "65-75", experienceLevel: "BEGINNER", placement: "GOLD", rawPoints: 5, divisionAthleteCount: 10, feePaidMinorUnits: 150_000 },
        { eventId: "e3", eventName: "Event 3", eventNumber: 3, divisionId: "d3", gender: "MALE", weightBand: "65-75", experienceLevel: "INTERMEDIATE", placement: "GOLD", rawPoints: 5, divisionAthleteCount: 8, feePaidMinorUnits: 150_000 },
      ],
      promotions: [
        {
          fromBelt: "White",
          toBelt: "Blue",
          fromLevel: "BEGINNER",
          toLevel: "INTERMEDIATE",
          effectiveEventNumber: 3,
          promotedAt: "2027-01-15T00:00:00Z",
        },
      ],
    });

    expect(summary.carriedPoints).toBe(2); // 1 pt per event for E1 and E2
    expect(summary.totalPoints).toBe(7); // 2 carried + 5 Gold in E3
    expect(summary.superfightEligibleByPromotion).toBe(false);
    expect(summary.event3Optional).toBe(true);

    // Can still win the ₹5,000 cash prize for Event 3!
    const prize = evaluateEventCashPrize({ placement: "GOLD", divisionAthleteCount: 8, organiserApprovedPayout: true });
    expect(prize.eligible).toBe(true);
    expect(prize.amountMinorUnits).toBe(DEFAULT_EVENT_CASH_PRIZE_MINOR_UNITS);
  });

  it("prevents changing weight class between events unless promoted", () => {
    const blocked = validateWeightClassChange({
      priorWeightBand: "65-75",
      priorEventNumber: 1,
      targetWeightBand: "75-85",
      targetEventNumber: 2,
      promotions: [],
    });
    expect(blocked.allowed).toBe(false);

    const allowedWithPromo = validateWeightClassChange({
      priorWeightBand: "65-75",
      priorEventNumber: 1,
      targetWeightBand: "75-85",
      targetEventNumber: 2,
      promotions: [
        {
          fromBelt: "White",
          toBelt: "Blue",
          fromLevel: "BEGINNER",
          toLevel: "INTERMEDIATE",
          effectiveEventNumber: 2,
          promotedAt: "2026-12-10T00:00:00Z",
        },
      ],
    });
    expect(allowedWithPromo.allowed).toBe(true);
  });
});

describe("Superfight Qualification & Post-Announcement Promotion Workflow (Part 10)", () => {
  it("requires at least 8 athletes separately in EACH of Event 1, Event 2, and Event 3", () => {
    expect(evaluateSuperfightDivisionEligibility({ event1: 8, event2: 8, event3: 8 }).eligible).toBe(true);
    // 24 combined across 3 events, but Event 3 only had 7 -> NOT eligible!
    expect(evaluateSuperfightDivisionEligibility({ event1: 9, event2: 8, event3: 7 }).eligible).toBe(false);
    // Only 1 event held with 16 athletes -> NOT eligible!
    expect(evaluateSuperfightDivisionEligibility({ event1: 16, event2: 0, event3: 0 }).eligible).toBe(false);
  });

  it("handles opponent acceptance, 3rd-ranked replacement, and cancellation (show money only to promoted athlete, NO bonus)", () => {
    const base = {
      promotedAthleteUserId: "u-promo",
      promotedAthleteShowMoneyMinorUnits: 450_000,
      originalOpponentUserId: "u-opp",
      originalOpponentShowMoneyMinorUnits: 450_000,
      thirdRankedUserId: "u-third",
      thirdRankedShowMoneyMinorUnits: 450_000,
      configuredWinnerBonusMinorUnits: 1_000_000,
    };

    const accepted = resolvePostAnnouncementSuperfight({ ...base, opponentResponse: "ACCEPTED", thirdRankedResponse: "NOT_OFFERED" });
    expect(accepted.status).toBe("CONFIRMED");
    expect(accepted.payouts).toHaveLength(2);
    expect(accepted.bonusAwarded).toBe(true);
    expect(accepted.winnerBonusMinorUnits).toBe(1_000_000);

    const offeredThird = resolvePostAnnouncementSuperfight({ ...base, opponentResponse: "DECLINED", thirdRankedResponse: "PENDING" });
    expect(offeredThird.status).toBe("OFFERED_TO_THIRD");
    expect(offeredThird.activeOpponentUserId).toBe("u-third");

    const thirdAccepted = resolvePostAnnouncementSuperfight({ ...base, opponentResponse: "DECLINED", thirdRankedResponse: "ACCEPTED" });
    expect(thirdAccepted.status).toBe("CONFIRMED_WITH_REPLACEMENT");
    expect(thirdAccepted.activeOpponentUserId).toBe("u-third");
    expect(thirdAccepted.payouts).toHaveLength(2);
    expect(thirdAccepted.bonusAwarded).toBe(true);

    const cancelled = resolvePostAnnouncementSuperfight({ ...base, opponentResponse: "DECLINED", thirdRankedResponse: "DECLINED" });
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.payouts).toEqual([{ userId: "u-promo", showMoneyMinorUnits: 450_000 }]);
    expect(cancelled.bonusAwarded).toBe(false);
    expect(cancelled.winnerBonusMinorUnits).toBe(0);
  });
});

describe("₹5,000 Cash Prize Eligibility (Part 11)", () => {
  it("requires Gold, >= 4 athletes (or approved merge), and organiser approval before payable", () => {
    expect(evaluateEventCashPrize({ placement: "SILVER", divisionAthleteCount: 10 }).eligible).toBe(false);
    expect(evaluateEventCashPrize({ placement: "GOLD", divisionAthleteCount: 3 }).eligible).toBe(false);

    const pending = evaluateEventCashPrize({ placement: "GOLD", divisionAthleteCount: 4 });
    expect(pending.eligible).toBe(true);
    expect(pending.status).toBe("PENDING_APPROVAL");

    const approved = evaluateEventCashPrize({ placement: "GOLD", divisionAthleteCount: 4, organiserApprovedPayout: true });
    expect(approved.status).toBe("APPROVED");
    expect(approved.amountMinorUnits).toBe(500_000);
  });
});
