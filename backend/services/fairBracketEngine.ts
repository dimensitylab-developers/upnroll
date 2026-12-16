import "server-only";
import { standardSeedOrder } from "./bracketEngine";

/**
 * Fair bracket seeding & teammate-separation engine (Part 4 & Part 6).
 * Uses all 6 athlete attributes collected on registration:
 *   1. Age
 *   2. Weight
 *   3. Belt
 *   4. Training years
 *   5. Match record (career wins / Up 'n Roll wins & losses)
 *   6. Gym / academy (kept apart in early rounds wherever possible)
 */

export type FairBracketParticipant = {
  registrationId: string;
  displayName?: string;
  age?: number;
  weightKg?: number | null;
  beltRank?: string;
  yearsTraining?: number;
  careerWins?: number;
  platformWins?: number;
  platformLosses?: number;
  gym?: string;
};

export type UnavoidableSameGymMatchup = {
  round: number;
  order: number;
  gym: string;
  registrationIds: [string, string];
  reason: string;
};

export type FairSeedingResult = {
  orderedRegistrationIds: string[];
  seedScores: Record<string, number>;
  avoidedSameGymPairs: number;
  unavoidableSameGymMatchups: UnavoidableSameGymMatchup[];
};

const BELT_WEIGHT: Record<string, number> = {
  white: 10,
  blue: 25,
  purple: 40,
  brown: 55,
  black: 70,
};

export function normalizeGymName(gym: string | undefined | null): string {
  return (gym ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Deterministic composite seed score using belt, training years, match record, age, and weight.
 * Higher score = higher seed (placed earlier in standardSeedOrder so top seeds meet late).
 */
export function computeFairSeedScore(p: FairBracketParticipant): number {
  const belt = BELT_WEIGHT[(p.beltRank ?? "").trim().toLowerCase()] ?? 10;
  const years = Math.min(20, Math.max(0, Number(p.yearsTraining ?? 0))) * 2;
  const wins = Math.min(30, Math.max(0, Number(p.platformWins ?? 0) + Number(p.careerWins ?? 0))) * 3;
  const losses = Math.min(20, Math.max(0, Number(p.platformLosses ?? 0))) * 0.75;
  // Subtle maturity/size tie-break within the same weight division (never dominates skill).
  const ageFactor = p.age && p.age > 0 ? Math.min(40, p.age) * 0.1 : 0;
  const weightFactor = p.weightKg && p.weightKg > 0 ? Math.min(120, p.weightKg) * 0.02 : 0;

  return Math.round((belt + years + wins - losses + ageFactor + weightFactor) * 100) / 100;
}

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function countSameGymRoundZeroPairs(
  orderedIds: string[],
  gymById: Map<string, string>,
  bracketSize: number
): number {
  const seedOrder = standardSeedOrder(bracketSize);
  const slots = seedOrder.map((seed) => (seed <= orderedIds.length ? orderedIds[seed - 1]! : null));
  let conflicts = 0;
  for (let i = 0; i < bracketSize / 2; i++) {
    const a = slots[i * 2];
    const b = slots[i * 2 + 1];
    if (!a || !b) continue;
    const gA = gymById.get(a) ?? "";
    const gB = gymById.get(b) ?? "";
    if (gA && gA === gB) conflicts++;
  }
  return conflicts;
}

function countSameGymHalfOverload(
  orderedIds: string[],
  gymById: Map<string, string>,
  bracketSize: number
): number {
  const seedOrder = standardSeedOrder(bracketSize);
  const slots = seedOrder.map((seed) => (seed <= orderedIds.length ? orderedIds[seed - 1]! : null));
  const half = bracketSize / 2;
  const countsA = new Map<string, number>();
  const countsB = new Map<string, number>();

  for (let i = 0; i < slots.length; i++) {
    const id = slots[i];
    if (!id) continue;
    const g = gymById.get(id) ?? "";
    if (!g) continue;
    const target = i < half ? countsA : countsB;
    target.set(g, (target.get(g) ?? 0) + 1);
  }

  let penalty = 0;
  const allGyms = new Set([...countsA.keys(), ...countsB.keys()]);
  for (const g of allGyms) {
    const a = countsA.get(g) ?? 0;
    const b = countsB.get(g) ?? 0;
    if (a + b >= 2) {
      penalty += Math.abs(a - b);
    }
  }
  return penalty;
}

/**
 * Produces a fair, deterministic seed order across all 6 athlete factors while separating
 * teammates from the same gym in Round 1 and balancing them across bracket halves.
 * - Never duplicates or drops any participant.
 * - Preserves top-seed positioning (Seed #1 is anchored unless swapping resolves a direct R1 conflict).
 * - Preserves an explicit explanation for any unavoidable same-gym Round 1 matchup.
 */
export function buildFairBracketOrder(participants: FairBracketParticipant[]): FairSeedingResult {
  // Deduplicate defensively while preserving deterministic order.
  const seen = new Set<string>();
  const unique: FairBracketParticipant[] = [];
  for (const p of participants) {
    if (!p.registrationId || seen.has(p.registrationId)) continue;
    seen.add(p.registrationId);
    unique.push(p);
  }

  if (unique.length === 0) {
    return {
      orderedRegistrationIds: [],
      seedScores: {},
      avoidedSameGymPairs: 0,
      unavoidableSameGymMatchups: [],
    };
  }

  const seedScores: Record<string, number> = {};
  const gymById = new Map<string, string>();
  const rawGymById = new Map<string, string>();

  for (const p of unique) {
    seedScores[p.registrationId] = computeFairSeedScore(p);
    gymById.set(p.registrationId, normalizeGymName(p.gym));
    rawGymById.set(p.registrationId, (p.gym ?? "").trim());
  }

  // Initial fair skill order (descending score, deterministic tie-break on name/id).
  const ordered = [...unique]
    .sort(
      (a, b) =>
        (seedScores[b.registrationId]! - seedScores[a.registrationId]!) ||
        (a.displayName ?? "").localeCompare(b.displayName ?? "") ||
        a.registrationId.localeCompare(b.registrationId)
    )
    .map((p) => p.registrationId);

  if (ordered.length < 2) {
    return {
      orderedRegistrationIds: ordered,
      seedScores,
      avoidedSameGymPairs: 0,
      unavoidableSameGymMatchups: [],
    };
  }

  const bracketSize = nextPowerOfTwo(ordered.length);
  const initialConflicts = countSameGymRoundZeroPairs(ordered, gymById, bracketSize);

  const objective = (ids: string[]) =>
    countSameGymRoundZeroPairs(ids, gymById, bracketSize) * 1000 +
    countSameGymHalfOverload(ids, gymById, bracketSize) * 10;

  // Greedy local swap optimization: prefer swaps between nearby seeds to preserve seeding fairness.
  let currentScore = objective(ordered);
  let improved = true;
  let guard = 0;
  while (improved && currentScore > 0 && guard < 64) {
    improved = false;
    guard++;
    let bestSwap: [number, number] | null = null;
    let bestScore = currentScore;
    let bestSeedDrift = Number.POSITIVE_INFINITY;

    // Anchor seed 0 (top seed) first; allow swapping any other pair (i >= 1).
    for (let i = 1; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        [ordered[i], ordered[j]] = [ordered[j]!, ordered[i]!];
        const nextScore = objective(ordered);
        const drift = Math.abs(j - i);
        if (nextScore < bestScore || (nextScore === bestScore && nextScore < currentScore && drift < bestSeedDrift)) {
          bestScore = nextScore;
          bestSeedDrift = drift;
          bestSwap = [i, j];
        }
        [ordered[i], ordered[j]] = [ordered[j]!, ordered[i]!];
      }
    }

    if (bestSwap && bestScore < currentScore) {
      const [i, j] = bestSwap;
      [ordered[i], ordered[j]] = [ordered[j]!, ordered[i]!];
      currentScore = bestScore;
      improved = true;
    }
  }

  // Audit final Round 0 matchups for any unavoidable teammate pairs.
  const seedOrder = standardSeedOrder(bracketSize);
  const finalSlots = seedOrder.map((seed) => (seed <= ordered.length ? ordered[seed - 1]! : null));
  const gymCounts = new Map<string, number>();
  for (const id of ordered) {
    const g = gymById.get(id) ?? "";
    if (g) gymCounts.set(g, (gymCounts.get(g) ?? 0) + 1);
  }

  const unavoidableSameGymMatchups: UnavoidableSameGymMatchup[] = [];
  for (let i = 0; i < bracketSize / 2; i++) {
    const a = finalSlots[i * 2];
    const b = finalSlots[i * 2 + 1];
    if (!a || !b) continue;
    const gA = gymById.get(a) ?? "";
    const gB = gymById.get(b) ?? "";
    if (gA && gA === gB) {
      const gymTotal = gymCounts.get(gA) ?? 2;
      const displayGym = rawGymById.get(a) || gA;
      unavoidableSameGymMatchups.push({
        round: 0,
        order: i,
        gym: displayGym,
        registrationIds: [a, b],
        reason:
          gymTotal > ordered.length / 2
            ? `${gymTotal} of ${ordered.length} athletes are from ${displayGym}, making an early same-gym bout unavoidable.`
            : `Remaining open Round 1 slots required pairing ${displayGym} teammates while preserving BYE/seed constraints.`,
      });
    }
  }

  return {
    orderedRegistrationIds: ordered,
    seedScores,
    avoidedSameGymPairs: Math.max(0, initialConflicts - unavoidableSameGymMatchups.length),
    unavoidableSameGymMatchups,
  };
}
