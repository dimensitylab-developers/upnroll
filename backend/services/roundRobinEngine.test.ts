import { describe, it, expect } from "vitest";
import { buildRoundRobinSchedule, computeRoundRobinStandings } from "./roundRobinEngine";

describe("buildRoundRobinSchedule", () => {
  for (const n of [4, 5, 6, 7, 8]) {
    it(`builds a complete, fair single round-robin schedule for ${n} athletes`, () => {
      const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
      const schedule = buildRoundRobinSchedule(ids);

      const expectedMatches = (n * (n - 1)) / 2;
      const expectedRounds = n % 2 === 0 ? n - 1 : n;

      expect(schedule.totalFixtures).toBe(expectedMatches);
      expect(schedule.matches).toHaveLength(expectedMatches);
      expect(schedule.roundsCount).toBe(expectedRounds);

      // Every unordered pair plays exact once; no self-matches; no duplicate fixtures.
      const seenPairs = new Set<string>();
      for (const m of schedule.matches) {
        expect(m.competitorA).toBeTruthy();
        expect(m.competitorB).toBeTruthy();
        expect(m.competitorA).not.toBe(m.competitorB);
        const key = [m.competitorA, m.competitorB].sort().join("::");
        expect(seenPairs.has(key)).toBe(false);
        seenPairs.add(key);
      }
      expect(seenPairs.size).toBe(expectedMatches);

      // No participant plays twice in the same round.
      for (let round = 0; round < expectedRounds; round++) {
        const roundMatches = schedule.matches.filter((m) => m.round === round);
        const playersInRound = roundMatches.flatMap((m) => [m.competitorA!, m.competitorB!]);
        expect(new Set(playersInRound).size).toBe(playersInRound.length);
      }

      // Odd counts: exactly 1 BYE per round, and each athlete gets exact 1 BYE total.
      if (n % 2 === 1) {
        expect(schedule.byeAssignments).toHaveLength(n);
        const byeRecipients = schedule.byeAssignments.map((b) => b.recipientRegistrationId);
        expect(new Set(byeRecipients).size).toBe(n);
        expect([...byeRecipients].sort()).toEqual([...ids].sort());
      } else {
        expect(schedule.byeAssignments).toHaveLength(0);
      }
    });
  }
});

describe("computeRoundRobinStandings", () => {
  it("ranks participants by wins, head-to-head, submissions, and point differential", () => {
    const standings = computeRoundRobinStandings(
      ["p1", "p2", "p3", "p4"],
      [
        { competitorARegistrationId: "p1", competitorBRegistrationId: "p2", winnerRegistrationId: "p1", status: "COMPLETED", resultMethod: "Submission", scoreA: 4, scoreB: 0 },
        { competitorARegistrationId: "p3", competitorBRegistrationId: "p4", winnerRegistrationId: "p3", status: "COMPLETED", resultMethod: "Points", scoreA: 2, scoreB: 0 },
        { competitorARegistrationId: "p1", competitorBRegistrationId: "p3", winnerRegistrationId: "p1", status: "COMPLETED", resultMethod: "Points", scoreA: 6, scoreB: 2 },
        { competitorARegistrationId: "p2", competitorBRegistrationId: "p4", winnerRegistrationId: "p2", status: "COMPLETED", resultMethod: "Submission", scoreA: 3, scoreB: 0 },
        { competitorARegistrationId: "p1", competitorBRegistrationId: "p4", winnerRegistrationId: "p1", status: "COMPLETED", resultMethod: "Points", scoreA: 5, scoreB: 0 },
        { competitorARegistrationId: "p2", competitorBRegistrationId: "p3", winnerRegistrationId: "p2", status: "COMPLETED", resultMethod: "Points", scoreA: 4, scoreB: 2 },
      ]
    );

    expect(standings.map((s) => s.registrationId)).toEqual(["p1", "p2", "p3", "p4"]);
    expect(standings[0]).toMatchObject({ rank: 1, wins: 3, losses: 0, submissionWins: 1 });
    expect(standings[1]).toMatchObject({ rank: 2, wins: 2, losses: 1, submissionWins: 1 });
  });

  it("blocks oversized Round Robin brackets (> 16 athletes) to prevent O(n^2) schedule explosions", () => {
    const tooMany = Array.from({ length: 17 }, (_, i) => `p${i + 1}`);
    expect(() => buildRoundRobinSchedule(tooMany)).toThrow(/limited to 16 athletes/i);
  });
});
