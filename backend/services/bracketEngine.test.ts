import { describe, it, expect } from "vitest";
import { standardSeedOrder, shuffleDeterministic, buildBracket, nextSlot, canCorrectResult } from "./bracketEngine";

describe("standardSeedOrder", () => {
  it("matches the known classic sequence for n=2", () => {
    expect(standardSeedOrder(2)).toEqual([1, 2]);
  });
  it("matches the known classic sequence for n=4", () => {
    expect(standardSeedOrder(4)).toEqual([1, 4, 2, 3]);
  });
  it("matches the known classic sequence for n=8", () => {
    expect(standardSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
  it("matches the known classic sequence for n=16", () => {
    expect(standardSeedOrder(16)).toEqual([1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]);
  });
  it("rejects a non-power-of-two size", () => {
    expect(() => standardSeedOrder(6)).toThrow();
  });
});

describe("shuffleDeterministic", () => {
  it("produces the same order for the same seed", () => {
    const items = ["a", "b", "c", "d", "e", "f"];
    expect(shuffleDeterministic(items, 42)).toEqual(shuffleDeterministic(items, 42));
  });
  it("produces a different order for a different seed (overwhelmingly likely)", () => {
    const items = ["a", "b", "c", "d", "e", "f", "g", "h"];
    expect(shuffleDeterministic(items, 1)).not.toEqual(shuffleDeterministic(items, 2));
  });
  it("preserves the same set of items", () => {
    const items = ["a", "b", "c", "d"];
    expect(shuffleDeterministic(items, 7).sort()).toEqual([...items].sort());
  });
});

describe("buildBracket", () => {
  it("builds a clean bracket for a power-of-two participant count (4)", () => {
    const { roundsCount, matches } = buildBracket(["p1", "p2", "p3", "p4"]);
    expect(roundsCount).toBe(2);
    const round0 = matches.filter((m) => m.round === 0);
    expect(round0).toHaveLength(2);
    expect(round0.every((m) => m.status === "SCHEDULED")).toBe(true);
    const final = matches.find((m) => m.round === 1);
    expect(final?.status).toBe("PENDING");
    expect(final?.competitorA).toBeNull();
    expect(final?.competitorB).toBeNull();
  });

  it("auto-resolves a single bye for an odd participant count (3) without deciding the final", () => {
    const { matches, byeAssignments } = buildBracket(["p1", "p2", "p3"]);
    const round0 = matches.filter((m) => m.round === 0);
    const byeMatch = round0.find((m) => m.status === "BYE");
    expect(byeMatch).toBeDefined();
    expect(byeMatch?.winner).not.toBeNull();
    expect(byeAssignments).toHaveLength(1);
    expect(byeAssignments[0]?.recipientRegistrationId).toBe(byeMatch?.winner);

    const final = matches.find((m) => m.round === 1);
    // The bye winner should already be pre-filled into the final, waiting on the other semi.
    expect([final?.competitorA, final?.competitorB]).toContain(byeMatch?.winner);
    expect(final?.status).toBe("PENDING");
    expect(final?.winner).toBeNull();
  });

  it("never creates fake BYEs in Round 1+ for any participant count (4..16, 47)", () => {
    for (const n of [4, 5, 6, 7, 8, 9, 10, 12, 16, 47]) {
      const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
      const { matches, roundsCount, byeAssignments } = buildBracket(ids);
      const bracketSize = 2 ** roundsCount;
      const byes = matches.filter((m) => m.status === "BYE");
      const playable = matches.filter((m) => m.status !== "BYE");

      expect(matches).toHaveLength(bracketSize - 1);
      expect(byes).toHaveLength(bracketSize - n);
      expect(byeAssignments).toHaveLength(bracketSize - n);
      expect(byes.every((m) => m.round === 0)).toBe(true);
      expect(playable).toHaveLength(n - 1);
      expect(playable.every((m) => m.winner === null)).toBe(true);
    }
  });

  it("every match has a valid winner only if COMPLETED or BYE", () => {
    const { matches } = buildBracket(["p1", "p2", "p3", "p4", "p5", "p6", "p7"]);
    for (const m of matches) {
      if (m.status === "PENDING" || m.status === "SCHEDULED") {
        expect(m.winner).toBeNull();
      }
    }
  });

  it("throws for fewer than two participants", () => {
    expect(() => buildBracket(["only-one"])).toThrow();
  });

  it("is deterministic given the same input order", () => {
    const ids = ["p1", "p2", "p3", "p4", "p5", "p6"];
    expect(buildBracket(ids)).toEqual(buildBracket(ids));
  });
});

describe("nextSlot", () => {
  it("even order advances to slot A of the next round", () => {
    expect(nextSlot(0, 0)).toEqual({ round: 1, order: 0, slot: "A" });
    expect(nextSlot(0, 2)).toEqual({ round: 1, order: 1, slot: "A" });
  });
  it("odd order advances to slot B of the next round", () => {
    expect(nextSlot(0, 1)).toEqual({ round: 1, order: 0, slot: "B" });
    expect(nextSlot(0, 3)).toEqual({ round: 1, order: 1, slot: "B" });
  });
  it("works across higher rounds", () => {
    expect(nextSlot(2, 5)).toEqual({ round: 3, order: 2, slot: "B" });
  });
});

describe("canCorrectResult", () => {
  it("allows correcting the final match (nothing downstream)", () => {
    expect(canCorrectResult(null)).toBe(true);
  });
  it("allows correcting when the downstream match hasn't been played", () => {
    expect(canCorrectResult("PENDING")).toBe(true);
    expect(canCorrectResult("SCHEDULED")).toBe(true);
  });
  it("blocks correcting once the downstream match is live or decided", () => {
    expect(canCorrectResult("LIVE")).toBe(false);
    expect(canCorrectResult("COMPLETED")).toBe(false);
    expect(canCorrectResult("BYE")).toBe(false);
  });
});
