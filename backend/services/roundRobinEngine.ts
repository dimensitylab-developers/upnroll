import "server-only";
import type { MatchSkeleton, ByeAssignmentRecord } from "./bracketEngine";

/**
 * Pure Round Robin tournament scheduler & standings calculator (Part 5).
 * Uses the standard circle (Berger) rotation method:
 * - Even n: n - 1 rounds, n(n-1)/2 total fixtures, 0 BYEs.
 * - Odd n:  n rounds, n(n-1)/2 real fixtures + 1 BYE per round;
 *           EVERY participant receives exact 1 BYE over the full schedule.
 * - Zero duplicate fixtures, zero overlapping same-round matches.
 */

export type RoundRobinSchedule = {
  roundsCount: number;
  totalFixtures: number;
  matches: MatchSkeleton[];
  byeAssignments: ByeAssignmentRecord[];
};

export const MAX_ROUND_ROBIN_PARTICIPANTS = 16;

export function buildRoundRobinSchedule(participantIds: string[]): RoundRobinSchedule {
  const unique = [...new Set(participantIds.filter(Boolean))];
  const n = unique.length;
  if (n < 2) {
    throw new Error("A Round Robin schedule needs at least two participants.");
  }
  if (n > MAX_ROUND_ROBIN_PARTICIPANTS) {
    throw new Error(
      `Round Robin is limited to ${MAX_ROUND_ROBIN_PARTICIPANTS} athletes per division (max ${(MAX_ROUND_ROBIN_PARTICIPANTS * (MAX_ROUND_ROBIN_PARTICIPANTS - 1)) / 2} matches). Use Single Elimination for larger brackets.`
    );
  }

  const isOdd = n % 2 === 1;
  const slots: (string | null)[] = isOdd ? [...unique, null] : [...unique];
  const m = slots.length; // always even
  const roundsCount = m - 1; // n - 1 for even n; n for odd n
  const matchesPerRound = m / 2;

  const matches: MatchSkeleton[] = [];
  const byeAssignments: ByeAssignmentRecord[] = [];
  const seedIndex = new Map(unique.map((id, idx) => [id, idx + 1]));

  const rotating = [...slots];
  for (let round = 0; round < roundsCount; round++) {
    let order = 0;
    for (let i = 0; i < matchesPerRound; i++) {
      const rawA = rotating[i] ?? null;
      const rawB = rotating[m - 1 - i] ?? null;

      // Alternate home/away corner across rounds for balanced scheduling.
      const a = round % 2 === 1 && i === 0 ? rawB : rawA;
      const b = round % 2 === 1 && i === 0 ? rawA : rawB;

      if (a === null || b === null) {
        const recipient = a ?? b;
        if (recipient) {
          byeAssignments.push({
            round,
            order,
            recipientRegistrationId: recipient,
            seedNumber: seedIndex.get(recipient) ?? 0,
            reason: `Round ${round + 1} rotating Round Robin BYE (each of ${n} athletes receives exactly 1 BYE).`,
          });
        }
        continue;
      }

      matches.push({
        round,
        order,
        competitorA: a,
        competitorB: b,
        status: "SCHEDULED",
        winner: null,
      });
      order++;
    }

    // Circle rotation: keep index 0 fixed, rotate indices 1..m-1 clockwise by 1.
    const last = rotating.pop()!;
    rotating.splice(1, 0, last);
  }

  return {
    roundsCount,
    totalFixtures: (n * (n - 1)) / 2,
    matches,
    byeAssignments,
  };
}

export type RoundRobinMatchResult = {
  competitorARegistrationId: string | null;
  competitorBRegistrationId: string | null;
  winnerRegistrationId: string | null;
  status: string;
  resultMethod?: string;
  scoreA?: number;
  scoreB?: number;
};

export type RoundRobinStandingRow = {
  registrationId: string;
  rank: number;
  played: number;
  wins: number;
  losses: number;
  submissionWins: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
};

export function computeRoundRobinStandings(
  participantIds: string[],
  matches: RoundRobinMatchResult[]
): RoundRobinStandingRow[] {
  const unique = [...new Set(participantIds.filter(Boolean))];
  const seedOrder = new Map(unique.map((id, idx) => [id, idx]));

  const stats = new Map<
    string,
    {
      played: number;
      wins: number;
      losses: number;
      submissionWins: number;
      pointsFor: number;
      pointsAgainst: number;
      beatOpponents: Set<string>;
    }
  >();

  for (const id of unique) {
    stats.set(id, {
      played: 0,
      wins: 0,
      losses: 0,
      submissionWins: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      beatOpponents: new Set(),
    });
  }

  for (const m of matches) {
    if (m.status !== "COMPLETED") continue;
    const a = m.competitorARegistrationId;
    const b = m.competitorBRegistrationId;
    if (!a || !b || !m.winnerRegistrationId) continue;

    const sA = stats.get(a);
    const sB = stats.get(b);
    if (!sA || !sB) continue;

    sA.played++;
    sB.played++;
    const pA = Number(m.scoreA ?? 0);
    const pB = Number(m.scoreB ?? 0);
    sA.pointsFor += pA;
    sA.pointsAgainst += pB;
    sB.pointsFor += pB;
    sB.pointsAgainst += pA;

    const isSub = /submission/i.test(m.resultMethod ?? "");
    if (m.winnerRegistrationId === a) {
      sA.wins++;
      sB.losses++;
      sA.beatOpponents.add(b);
      if (isSub) sA.submissionWins++;
    } else if (m.winnerRegistrationId === b) {
      sB.wins++;
      sA.losses++;
      sB.beatOpponents.add(a);
      if (isSub) sB.submissionWins++;
    }
  }

  const rows = unique.map((id) => {
    const s = stats.get(id)!;
    return {
      registrationId: id,
      played: s.played,
      wins: s.wins,
      losses: s.losses,
      submissionWins: s.submissionWins,
      pointsFor: s.pointsFor,
      pointsAgainst: s.pointsAgainst,
      pointDiff: s.pointsFor - s.pointsAgainst,
    };
  });

  rows.sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    // Head-to-head tiebreaker for tied wins
    const aBeatB = stats.get(a.registrationId)?.beatOpponents.has(b.registrationId) ?? false;
    const bBeatA = stats.get(b.registrationId)?.beatOpponents.has(a.registrationId) ?? false;
    if (aBeatB && !bBeatA) return -1;
    if (bBeatA && !aBeatB) return 1;
    if (b.submissionWins !== a.submissionWins) return b.submissionWins - a.submissionWins;
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    return (seedOrder.get(a.registrationId) ?? 0) - (seedOrder.get(b.registrationId) ?? 0);
  });

  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
