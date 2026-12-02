import { describe, it, expect } from "vitest";
import {
  bestTwoEventPoints,
  compareRankingRows,
  computeRecord,
  deriveBracketPlacements,
  isSuperfightEligible,
  MEDAL_POINTS,
  placementPointsFor,
  scoreBracketEvent,
  superfightEligibleIndices,
  winLossPointsStrategy,
} from "./rankingEngine";

describe("computeRecord", () => {
  it("counts wins and losses only from decided matches the fighter competed in", () => {
    const matches = [
      { winnerUserId: "u1", competitorUserIds: ["u1", "u2"] },
      { winnerUserId: "u2", competitorUserIds: ["u1", "u2"] },
      { winnerUserId: "u1", competitorUserIds: ["u1", "u3"] },
      { winnerUserId: "u3", competitorUserIds: ["u4", "u3"] },
    ];
    expect(computeRecord("u1", matches)).toEqual({ wins: 2, losses: 1 });
  });

  it("ignores matches with no winner yet (not decided)", () => {
    const matches = [{ winnerUserId: null, competitorUserIds: ["u1", "u2"] }];
    expect(computeRecord("u1", matches)).toEqual({ wins: 0, losses: 0 });
  });

  it("returns zeros for a fighter with no matches", () => {
    expect(computeRecord("u-nobody", [])).toEqual({ wins: 0, losses: 0 });
  });
});

describe("placement points (Instagram rules)", () => {
  it("awards 5 / 3 / 2 / 1 when the bracket has at least 4 athletes", () => {
    expect(placementPointsFor("GOLD", 4)).toBe(MEDAL_POINTS.GOLD);
    expect(placementPointsFor("SILVER", 8)).toBe(MEDAL_POINTS.SILVER);
    expect(placementPointsFor("BRONZE", 4)).toBe(MEDAL_POINTS.BRONZE);
    expect(placementPointsFor("PARTICIPATED", 4)).toBe(MEDAL_POINTS.PARTICIPATED);
  });

  it("collapses medals to participation when the bracket has fewer than 4 athletes", () => {
    expect(placementPointsFor("GOLD", 3)).toBe(1);
    expect(placementPointsFor("SILVER", 2)).toBe(1);
    expect(placementPointsFor("BRONZE", 3)).toBe(1);
  });
});

describe("deriveBracketPlacements", () => {
  it("marks gold, silver, dual bronze, and participated in a 4-person bracket", () => {
    const placements = deriveBracketPlacements({
      participantRegistrationIds: ["r1", "r2", "r3", "r4"],
      roundsCount: 2,
      matches: [
        {
          round: 0,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r2",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
        {
          round: 0,
          competitorARegistrationId: "r3",
          competitorBRegistrationId: "r4",
          winnerRegistrationId: "r3",
          status: "COMPLETED",
        },
        {
          round: 1,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r3",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
      ],
    });
    expect(placements.get("r1")).toBe("GOLD");
    expect(placements.get("r3")).toBe("SILVER");
    expect(placements.get("r2")).toBe("BRONZE");
    expect(placements.get("r4")).toBe("BRONZE");
  });

  it("does not assign medals until the final is decided", () => {
    const placements = deriveBracketPlacements({
      participantRegistrationIds: ["r1", "r2", "r3", "r4"],
      roundsCount: 2,
      matches: [
        {
          round: 0,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r2",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
        {
          round: 0,
          competitorARegistrationId: "r3",
          competitorBRegistrationId: "r4",
          winnerRegistrationId: "r3",
          status: "COMPLETED",
        },
        {
          round: 1,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r3",
          winnerRegistrationId: null,
          status: "PENDING",
        },
      ],
    });
    expect(placements.get("r1")).toBe("PARTICIPATED");
    expect(placements.get("r3")).toBe("PARTICIPATED");
  });
});

describe("scoreBracketEvent", () => {
  it("scores a full 4-person bracket with medal points", () => {
    const scores = scoreBracketEvent({
      participantRegistrationIds: ["r1", "r2", "r3", "r4"],
      roundsCount: 2,
      matches: [
        {
          round: 0,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r2",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
        {
          round: 0,
          competitorARegistrationId: "r3",
          competitorBRegistrationId: "r4",
          winnerRegistrationId: "r3",
          status: "COMPLETED",
        },
        {
          round: 1,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r3",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
      ],
    });
    const byId = Object.fromEntries(scores.map((s) => [s.registrationId, s.points]));
    expect(byId).toEqual({ r1: 5, r3: 3, r2: 2, r4: 2 });
  });

  it("awards only participation points when fewer than 4 athletes", () => {
    const scores = scoreBracketEvent({
      participantRegistrationIds: ["r1", "r2"],
      roundsCount: 1,
      matches: [
        {
          round: 0,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r2",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
      ],
    });
    expect(scores.map((s) => s.points).sort()).toEqual([1, 1]);
  });

  it("returns no scores until the final is decided", () => {
    const scores = scoreBracketEvent({
      participantRegistrationIds: ["r1", "r2", "r3", "r4"],
      roundsCount: 2,
      matches: [
        {
          round: 0,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r2",
          winnerRegistrationId: "r1",
          status: "COMPLETED",
        },
        {
          round: 1,
          competitorARegistrationId: "r1",
          competitorBRegistrationId: "r3",
          winnerRegistrationId: null,
          status: "PENDING",
        },
      ],
    });
    expect(scores).toEqual([]);
  });
});

describe("bestTwoEventPoints + compareRankingRows", () => {
  it("sums the two highest event scores", () => {
    expect(bestTwoEventPoints([5, 1, 3])).toBe(8);
    expect(bestTwoEventPoints([2])).toBe(2);
    expect(bestTwoEventPoints([])).toBe(0);
  });

  it("breaks ties on best-two then wins", () => {
    const a = { points: 6, bestTwoPoints: 6, wins: 2, displayName: "A" };
    const b = { points: 6, bestTwoPoints: 5, wins: 4, displayName: "B" };
    const c = { points: 6, bestTwoPoints: 6, wins: 3, displayName: "C" };
    expect(compareRankingRows(a, b)).toBeLessThan(0);
    expect(compareRankingRows(c, a)).toBeLessThan(0);
  });
});

describe("superfight eligibility", () => {
  it("requires at least 8 athletes in the weight class", () => {
    expect(superfightEligibleIndices(7)).toEqual([]);
    expect(superfightEligibleIndices(8)).toEqual([0, 1]);
    expect(isSuperfightEligible(0, 8)).toBe(true);
    expect(isSuperfightEligible(1, 8)).toBe(true);
    expect(isSuperfightEligible(2, 8)).toBe(false);
    expect(isSuperfightEligible(0, 7)).toBe(false);
  });
});

describe("winLossPointsStrategy (legacy)", () => {
  it("still awards 3 points per win for older callers", () => {
    expect(winLossPointsStrategy({ wins: 4, losses: 10 })).toBe(12);
  });
});
