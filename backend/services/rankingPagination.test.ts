import { describe, expect, it } from "vitest";
import { compareRankingRows } from "./rankingEngine";

type SlimEntry = {
  rank: number;
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: "BEGINNER" | "INTERMEDIATE";
  displayName: string;
  slug: string;
  academy: string;
  wins: number;
  losses: number;
  points: number;
  bestTwoPoints: number;
  superfightEligible: boolean;
};

function paginateEntries(entries: SlimEntry[], page: number, pageSize: number, search = "") {
  const q = search.trim().toLowerCase();
  const sorted = [...entries].sort((a, b) => compareRankingRows(a, b));
  const withGlobalRanks = sorted.map((e, idx) => ({ ...e, rank: idx + 1 }));
  const filtered = q
    ? withGlobalRanks.filter(
        (e) => e.displayName.toLowerCase().includes(q) || e.academy.toLowerCase().includes(q)
      )
    : withGlobalRanks;
  const start = (page - 1) * pageSize;
  const slice = filtered.slice(start, start + pageSize);
  return {
    total: filtered.length,
    page,
    pageSize,
    hasMore: start + slice.length < filtered.length,
    entries: slice,
  };
}

describe("rankings pagination & payload size (Part 12 Issue B)", () => {
  const dataset: SlimEntry[] = Array.from({ length: 1200 }, (_, i) => ({
    rank: 0,
    gender: i % 4 === 0 ? "FEMALE" : "MALE",
    weightBand: i % 4 === 0 ? "-55" : "65-75",
    level: i % 2 === 0 ? "BEGINNER" : "INTERMEDIATE",
    displayName: `Grappler Athlete ${String(i + 1).padStart(4, "0")}`,
    slug: `grappler-athlete-${String(i + 1).padStart(4, "0")}`,
    academy: `Academy Team ${(i % 30) + 1}`,
    wins: (1200 - i) % 12,
    losses: i % 4,
    points: Math.floor((1200 - i) / 50),
    bestTwoPoints: Math.floor((1200 - i) / 75),
    superfightEligible: i < 2,
  }));

  it("slices 1,200 users into 25-row pages preserving exact global rank numbers", () => {
    const page1 = paginateEntries(dataset, 1, 25);
    const page2 = paginateEntries(dataset, 2, 25);
    const lastPage = paginateEntries(dataset, 48, 25);

    expect(page1.entries).toHaveLength(25);
    expect(page1.entries[0]!.rank).toBe(1);
    expect(page1.entries[24]!.rank).toBe(25);
    expect(page1.hasMore).toBe(true);

    expect(page2.entries).toHaveLength(25);
    expect(page2.entries[0]!.rank).toBe(26);
    expect(page2.entries[24]!.rank).toBe(50);

    expect(lastPage.entries).toHaveLength(25);
    expect(lastPage.entries[24]!.rank).toBe(1200);
    expect(lastPage.hasMore).toBe(false);
  });

  it("preserves global ranks when searching deep into the 1,200-athlete roster", () => {
    const res = paginateEntries(dataset, 1, 25, "Athlete 0999");
    expect(res.total).toBe(1);
    expect(res.entries[0]!.displayName).toBe("Grappler Athlete 0999");
    expect(res.entries[0]!.rank).toBeGreaterThan(25);
  });

  it("cuts serialized JSON payload by >95% compared to sending all 1,200 rows", () => {
    const fullPayloadBytes = Buffer.byteLength(JSON.stringify(dataset), "utf8");
    const page1PayloadBytes = Buffer.byteLength(JSON.stringify(paginateEntries(dataset, 1, 25)), "utf8");

    expect(page1PayloadBytes).toBeLessThan(fullPayloadBytes * 0.05);
    expect(page1PayloadBytes).toBeLessThan(12_000); // ~5-6 KB for 25 slim rows
  });
});
