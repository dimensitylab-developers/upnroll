import { describe, expect, it } from "vitest";
import {
  formatStatusBadge,
  getBracketSummary,
  getMatchTag,
  getRoundLabel,
  type BracketMatchRow,
} from "./bracket-view";

const SAMPLE_8_BRACKET: BracketMatchRow[] = [
  { round: 0, order: 0, competitorAName: "Sneha Kadam 2", competitorBName: null, winnerName: "Sneha Kadam 2", status: "BYE", resultMethod: "BYE" },
  { round: 0, order: 1, competitorAName: "Uma Kadam 2", competitorBName: "Neha Kadam 2", winnerName: "Neha Kadam 2", status: "COMPLETED", resultMethod: "Points" },
  { round: 0, order: 2, competitorAName: "Lata Kadam 2", competitorBName: "Esha Kadam 2", winnerName: "Lata Kadam 2", status: "COMPLETED", resultMethod: "Submission" },
  { round: 0, order: 3, competitorAName: "Kiran Kadam 2", competitorBName: "Maya Kadam 2", winnerName: "Maya Kadam 2", status: "COMPLETED", resultMethod: "Points" },
  { round: 1, order: 0, competitorAName: "Sneha Kadam 2", competitorBName: "Neha Kadam 2", winnerName: "Sneha Kadam 2", status: "COMPLETED", resultMethod: "Points" },
  { round: 1, order: 1, competitorAName: "Lata Kadam 2", competitorBName: "Maya Kadam 2", winnerName: "Maya Kadam 2", status: "COMPLETED", resultMethod: "Points" },
  { round: 2, order: 0, competitorAName: "Sneha Kadam 2", competitorBName: "Maya Kadam 2", winnerName: "Sneha Kadam 2", status: "COMPLETED", resultMethod: "Points" },
];

describe("BracketView helpers", () => {
  it("labels rounds correctly for 8-, 16-, and 32-athlete brackets", () => {
    expect(getRoundLabel(0, 3)).toBe("Quarter-finals");
    expect(getRoundLabel(1, 3)).toBe("Semi-finals");
    expect(getRoundLabel(2, 3)).toBe("Final");
    expect(getRoundLabel(0, 4)).toBe("Round of 16");
    expect(getRoundLabel(0, 5)).toBe("Round of 32");
  });

  it("generates clear match tags per round", () => {
    expect(getMatchTag(0, 3, 0)).toBe("QF1");
    expect(getMatchTag(0, 3, 3)).toBe("QF4");
    expect(getMatchTag(1, 3, 1)).toBe("SF2");
    expect(getMatchTag(2, 3, 0)).toBe("FINAL");
    expect(getMatchTag(0, 4, 2)).toBe("R1·M3");
  });

  it("formats status badges cleanly including result methods and BYE", () => {
    expect(formatStatusBadge("BYE", "BYE").label).toBe("BYE · ADV");
    expect(formatStatusBadge("COMPLETED", "Points").label).toBe("DONE · POINTS");
    expect(formatStatusBadge("COMPLETED", "NONE").label).toBe("DONE");
    expect(formatStatusBadge("LIVE").label).toBe("LIVE");
  });

  it("computes accurate progress summary and champion name", () => {
    expect(getBracketSummary(SAMPLE_8_BRACKET, 3)).toEqual({
      totalPlayable: 6,
      completed: 6,
      live: 0,
      byeCount: 1,
      championName: "Sneha Kadam 2",
    });

    const unfinished = SAMPLE_8_BRACKET.map((m) =>
      m.round === 2 ? { ...m, status: "SCHEDULED", winnerName: null } : m
    );
    expect(getBracketSummary(unfinished, 3)).toEqual({
      totalPlayable: 6,
      completed: 5,
      live: 0,
      byeCount: 1,
      championName: null,
    });
  });
});
