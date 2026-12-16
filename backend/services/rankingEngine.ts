import "server-only";

/**
 * Pure ranking logic — no DB, no I/O.
 * Placement points (client Instagram rules):
 *   Gold +5, Silver +3, Bronze +2, competed (no medal) +1
 *   Medals only count when the bracket has at least 4 athletes.
 * Rankings are maintained per gender + weight class + experience level.
 * Ties break on best 2 event scores. Superfight: top 2 when the class has ≥ 8 athletes.
 */

export const MEDAL_POINTS = {
  GOLD: 5,
  SILVER: 3,
  BRONZE: 2,
  PARTICIPATED: 1,
} as const;

export const MIN_ATHLETES_FOR_MEDALS = 4;
export const MIN_ATHLETES_FOR_SUPERFIGHT = 8;

export type Placement = keyof typeof MEDAL_POINTS;
export type DecidedMatch = { winnerUserId: string | null; competitorUserIds: string[] };

export type BracketMatchInput = {
  round: number;
  competitorARegistrationId: string | null;
  competitorBRegistrationId: string | null;
  winnerRegistrationId: string | null;
  status: string;
  resultMethod?: string;
  scoreA?: number;
  scoreB?: number;
  durationSeconds?: number | null;
};

export type RankingScopeKey = {
  gender: string;
  weightBand: string;
  experienceLevel: string;
};

export type EventPlacementResult = {
  registrationId: string;
  placement: Placement;
  points: number;
  /** Deterministic 3rd vs 4th place between the two semi-final Bronze medallists (both still receive 2 points). */
  bronzePlace?: 3 | 4 | null;
  /** Whether this placement qualifies for the ₹5,000 event winner cash prize (Gold + >= 4 athletes). */
  prizeEligible?: boolean;
};

export type BronzeTiebreakStats = {
  registrationId: string;
  submissionWins: number;
  totalMatchPoints: number;
  semiFinalMatchPoints: number;
  semiFinalDurationSeconds: number;
  seedNumber: number;
};

/**
 * Deterministic 3rd vs 4th placing between the two semi-final losers (Part 7).
 * Order:
 *  1. Submission victories (higher first)
 *  2. Total match points across the bracket (higher first)
 *  3. Semi-final match points (higher first)
 *  4. Who lasted longer in the semi-final (higher durationSeconds first)
 *  5. Higher bracket seed (lower seedNumber first)
 * Both athletes ALWAYS receive 2 bronze ranking points regardless of 3rd vs 4th place.
 */
export function compareBronzeMedallists(a: BronzeTiebreakStats, b: BronzeTiebreakStats): number {
  return (
    b.submissionWins - a.submissionWins ||
    b.totalMatchPoints - a.totalMatchPoints ||
    b.semiFinalMatchPoints - a.semiFinalMatchPoints ||
    b.semiFinalDurationSeconds - a.semiFinalDurationSeconds ||
    a.seedNumber - b.seedNumber ||
    a.registrationId.localeCompare(b.registrationId)
  );
}

export function rankBronzeMedallists(
  bronzeIds: string[],
  input: {
    participantRegistrationIds: string[];
    roundsCount: number;
    matches: BracketMatchInput[];
  }
): Map<string, 3 | 4> {
  const result = new Map<string, 3 | 4>();
  if (bronzeIds.length === 0) return result;

  const semiRound = input.roundsCount >= 2 ? input.roundsCount - 2 : -1;
  const seedByReg = new Map(input.participantRegistrationIds.map((id, idx) => [id, idx + 1]));

  const stats: BronzeTiebreakStats[] = bronzeIds.map((regId) => {
    let submissionWins = 0;
    let totalMatchPoints = 0;
    let semiFinalMatchPoints = 0;
    let semiFinalDurationSeconds = 0;

    for (const m of input.matches) {
      if (m.status !== "COMPLETED") continue;
      const isA = m.competitorARegistrationId === regId;
      const isB = m.competitorBRegistrationId === regId;
      if (!isA && !isB) continue;

      const ownScore = isA ? Number(m.scoreA ?? 0) : Number(m.scoreB ?? 0);
      totalMatchPoints += ownScore;

      if (m.winnerRegistrationId === regId && /submission/i.test(m.resultMethod ?? "")) {
        submissionWins += 1;
      }

      if (m.round === semiRound) {
        semiFinalMatchPoints = ownScore;
        semiFinalDurationSeconds = Number(m.durationSeconds ?? 0);
      }
    }

    return {
      registrationId: regId,
      submissionWins,
      totalMatchPoints,
      semiFinalMatchPoints,
      semiFinalDurationSeconds,
      seedNumber: seedByReg.get(regId) ?? Number.MAX_SAFE_INTEGER,
    };
  });

  stats.sort(compareBronzeMedallists);
  if (stats[0]) result.set(stats[0].registrationId, 3);
  if (stats[1]) result.set(stats[1].registrationId, 4);
  return result;
}

export function computeRecord(fighterUserId: string, matches: DecidedMatch[]): { wins: number; losses: number } {
  let wins = 0;
  let losses = 0;
  for (const m of matches) {
    if (!m.competitorUserIds.includes(fighterUserId) || !m.winnerUserId) continue;
    if (m.winnerUserId === fighterUserId) wins++;
    else losses++;
  }
  return { wins, losses };
}

/** @deprecated Kept for older call sites; prefer placementPointsFor. */
export type RankingStrategy = (record: { wins: number; losses: number }) => number;

/** Legacy placeholder (3 per win). Prefer medal / placement points. */
export const winLossPointsStrategy: RankingStrategy = ({ wins }) => wins * 3;

export function placementPointsFor(placement: Placement, athleteCount: number): number {
  if (athleteCount < MIN_ATHLETES_FOR_MEDALS) return MEDAL_POINTS.PARTICIPATED;
  return MEDAL_POINTS[placement];
}

function isDecidedStatus(status: string): boolean {
  return status === "COMPLETED" || status === "BYE";
}

function loserOf(match: BracketMatchInput): string | null {
  if (!match.winnerRegistrationId) return null;
  const a = match.competitorARegistrationId;
  const b = match.competitorBRegistrationId;
  if (a && a === match.winnerRegistrationId) return b;
  if (b && b === match.winnerRegistrationId) return a;
  return null;
}

/**
 * Derive Gold / Silver / Bronze / Participated for a single-elim bracket.
 * Dual bronze: both semi-final losers earn bronze when there is a semi round.
 * Medals are only awarded once the final has a decided winner.
 */
export function deriveBracketPlacements(input: {
  participantRegistrationIds: string[];
  roundsCount: number;
  matches: BracketMatchInput[];
}): Map<string, Placement> {
  const placements = new Map<string, Placement>();
  const participants = [...new Set(input.participantRegistrationIds.filter(Boolean))];

  for (const id of participants) {
    placements.set(id, "PARTICIPATED");
  }

  // Anyone who appeared in a match also counts as competed (covers incomplete participant lists).
  for (const match of input.matches) {
    for (const id of [match.competitorARegistrationId, match.competitorBRegistrationId]) {
      if (id && !placements.has(id)) placements.set(id, "PARTICIPATED");
    }
  }

  if (input.roundsCount < 1) return placements;

  const finalRound = input.roundsCount - 1;
  const finalMatch = input.matches.find((m) => m.round === finalRound);
  if (!finalMatch || !isDecidedStatus(finalMatch.status) || !finalMatch.winnerRegistrationId) {
    return placements;
  }

  placements.set(finalMatch.winnerRegistrationId, "GOLD");
  const silver = loserOf(finalMatch);
  if (silver) placements.set(silver, "SILVER");

  if (input.roundsCount >= 2) {
    const semiRound = input.roundsCount - 2;
    for (const match of input.matches) {
      if (match.round !== semiRound || !isDecidedStatus(match.status) || !match.winnerRegistrationId) continue;
      const bronze = loserOf(match);
      if (bronze && placements.get(bronze) === "PARTICIPATED") {
        placements.set(bronze, "BRONZE");
      }
    }
  }

  return placements;
}

export function isBracketFinalDecided(input: {
  roundsCount: number;
  matches: BracketMatchInput[];
}): boolean {
  if (input.roundsCount < 1) return false;
  const finalRound = input.roundsCount - 1;
  const finalMatch = input.matches.find((m) => m.round === finalRound);
  return Boolean(finalMatch && isDecidedStatus(finalMatch.status) && finalMatch.winnerRegistrationId);
}

export function scoreBracketEvent(input: {
  participantRegistrationIds: string[];
  roundsCount: number;
  matches: BracketMatchInput[];
}): EventPlacementResult[] {
  // No ranking points until the final is decided — mid-bracket recalcs must not hand out +1 early.
  if (!isBracketFinalDecided(input)) return [];

  const athleteCount = Math.max(
    input.participantRegistrationIds.filter(Boolean).length,
    new Set(
      input.matches.flatMap((m) => [m.competitorARegistrationId, m.competitorBRegistrationId].filter(Boolean) as string[])
    ).size
  );
  const placements = deriveBracketPlacements(input);
  const bronzeIds = [...placements.entries()]
    .filter(([, placement]) => placement === "BRONZE")
    .map(([registrationId]) => registrationId);
  const bronzePlaces = rankBronzeMedallists(bronzeIds, input);

  return [...placements.entries()].map(([registrationId, placement]) => ({
    registrationId,
    placement,
    points: placementPointsFor(placement, athleteCount),
    bronzePlace: bronzePlaces.get(registrationId) ?? null,
    prizeEligible: placement === "GOLD" && athleteCount >= MIN_ATHLETES_FOR_MEDALS,
  }));
}

/** Sum of the two highest event scores (or all scores when fewer than two). */
export function bestTwoEventPoints(eventScores: number[]): number {
  if (eventScores.length === 0) return 0;
  const sorted = [...eventScores].sort((a, b) => b - a);
  return sorted.slice(0, 2).reduce((sum, n) => sum + n, 0);
}

export type AggregateRankingInput = {
  userId: string;
  scope: RankingScopeKey;
  eventScores: number[];
  wins: number;
  losses: number;
};

export type AggregateRankingRow = RankingScopeKey & {
  userId: string;
  wins: number;
  losses: number;
  points: number;
  bestTwoPoints: number;
  eventCount: number;
};

export function aggregateScopedRankings(rows: AggregateRankingInput[]): AggregateRankingRow[] {
  return rows.map((row) => ({
    userId: row.userId,
    gender: row.scope.gender,
    weightBand: row.scope.weightBand,
    experienceLevel: row.scope.experienceLevel,
    wins: row.wins,
    losses: row.losses,
    points: row.eventScores.reduce((sum, n) => sum + n, 0),
    bestTwoPoints: bestTwoEventPoints(row.eventScores),
    eventCount: row.eventScores.length,
  }));
}

/** Sort: total points → best 2 events → wins → stable name/id. */
export function compareRankingRows(
  a: { points: number; bestTwoPoints: number; wins: number; displayName?: string; userId?: string },
  b: { points: number; bestTwoPoints: number; wins: number; displayName?: string; userId?: string }
): number {
  return (
    b.points - a.points ||
    b.bestTwoPoints - a.bestTwoPoints ||
    b.wins - a.wins ||
    (a.displayName ?? "").localeCompare(b.displayName ?? "") ||
    (a.userId ?? "").localeCompare(b.userId ?? "")
  );
}

/**
 * Top 2 earn a superfight when the weight class has at least MIN_ATHLETES_FOR_SUPERFIGHT athletes.
 * Indices are 0-based into a list already ordered by compareRankingRows (best first).
 */
export function superfightEligibleIndices(athleteCount: number): number[] {
  if (athleteCount < MIN_ATHLETES_FOR_SUPERFIGHT) return [];
  return athleteCount === 1 ? [0] : [0, 1];
}

export function isSuperfightEligible(rankIndexZeroBased: number, athleteCount: number): boolean {
  return superfightEligibleIndices(athleteCount).includes(rankIndexZeroBased);
}
