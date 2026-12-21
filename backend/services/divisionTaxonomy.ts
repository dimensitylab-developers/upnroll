export type DivisionGender = "MALE" | "FEMALE";
export type DivisionExperience = "BEGINNER" | "INTERMEDIATE";

export type TaxonomyBand = {
  weightBand: string;
  weightMinKg: number | null;
  weightMaxKg: number | null;
  label: string;
};

export type TaxonomySeed = {
  gender: DivisionGender;
  experienceLevel: DivisionExperience;
  weightBand: string;
  weightMinKg: number | null;
  weightMaxKg: number | null;
  name: string;
  discipline: string;
};

export const WOMEN_BANDS: TaxonomyBand[] = [
  { weightBand: "-55", weightMinKg: null, weightMaxKg: 55, label: "-55 kg" },
  { weightBand: "-60", weightMinKg: 55, weightMaxKg: 60, label: "-60 kg" },
  { weightBand: "+60", weightMinKg: 60, weightMaxKg: null, label: "+60 kg" },
];

export const MEN_BANDS: TaxonomyBand[] = [
  { weightBand: "-55", weightMinKg: null, weightMaxKg: 55, label: "-55 kg" },
  { weightBand: "55-65", weightMinKg: 55, weightMaxKg: 65, label: "55-65 kg" },
  { weightBand: "65-75", weightMinKg: 65, weightMaxKg: 75, label: "65-75 kg" },
  { weightBand: "75-85", weightMinKg: 75, weightMaxKg: 85, label: "75-85 kg" },
  { weightBand: "+85", weightMinKg: 85, weightMaxKg: null, label: "85+ kg" },
];

const WOMEN_LEGACY_BAND_MAP: Record<string, string> = {
  "55-65": "-60",
  "-65": "-60",
  "55-60": "-60",
  "+65": "+60",
  "65+": "+60",
  "60+": "+60",
};

/** Normalize legacy stored weight-band codes onto the current gender-specific taxonomy. */
export function canonicalizeWeightBandForGender(gender: string | null | undefined, weightBand: string | null | undefined): string {
  const g = (gender ?? "").trim().toUpperCase();
  const wb = (weightBand ?? "").trim().replace(/\s*kgs?$/i, "").trim();
  if (!wb) return "";
  if (g === "FEMALE" || g === "WOMEN") {
    return WOMEN_LEGACY_BAND_MAP[wb] ?? wb;
  }
  if (g === "MALE" || g === "MEN") {
    if (wb === "85+") return "+85";
    return wb;
  }
  return wb;
}

/** Expand a canonical weightBand query to also match legacy Women DB bands (55-65 / +65) so live rows never vanish. */
export function weightBandQueryValues(gender: string | null | undefined, weightBand: string): string[] {
  const canonical = canonicalizeWeightBandForGender(gender, weightBand);
  const g = (gender ?? "").trim().toUpperCase();
  if (g === "FEMALE" || g === "WOMEN") {
    if (canonical === "-60") return ["-60", "55-65", "-65", "55-60"];
    if (canonical === "+60") return ["+60", "+65", "65+", "60+"];
  }
  if (g === "MALE" || g === "MEN") {
    if (canonical === "+85") return ["+85", "85+"];
  }
  return [canonical];
}

export function isValidWeightBandForGender(gender: string | null | undefined, weightBand: string): boolean {
  const g = (gender ?? "").trim().toUpperCase();
  const canonical = canonicalizeWeightBandForGender(g, weightBand);
  if (g === "FEMALE" || g === "WOMEN") {
    return WOMEN_BANDS.some((b) => b.weightBand === canonical);
  }
  if (g === "MALE" || g === "MEN") {
    return MEN_BANDS.some((b) => b.weightBand === canonical);
  }
  return WOMEN_BANDS.some((b) => b.weightBand === canonical) || MEN_BANDS.some((b) => b.weightBand === canonical);
}

const EXPERIENCES: DivisionExperience[] = ["BEGINNER", "INTERMEDIATE"];

function experienceLabel(level: DivisionExperience) {
  return level === "BEGINNER" ? "Beginner" : "Intermediate";
}

export function divisionDisplayName(
  gender: DivisionGender,
  weightLabel: string,
  experienceLevel: DivisionExperience
) {
  const who = gender === "FEMALE" ? "Women" : "Men";
  return `${who} ${weightLabel} · ${experienceLabel(experienceLevel)}`;
}

/** Road to Super Fight / Jan 2027 approved grid. */
export function roadToSuperFightDivisionSeeds(): TaxonomySeed[] {
  const seeds: TaxonomySeed[] = [];
  for (const band of WOMEN_BANDS) {
    for (const experienceLevel of EXPERIENCES) {
      seeds.push({
        gender: "FEMALE",
        experienceLevel,
        weightBand: band.weightBand,
        weightMinKg: band.weightMinKg,
        weightMaxKg: band.weightMaxKg,
        name: divisionDisplayName("FEMALE", band.label, experienceLevel),
        discipline: "No-Gi",
      });
    }
  }
  for (const band of MEN_BANDS) {
    for (const experienceLevel of EXPERIENCES) {
      seeds.push({
        gender: "MALE",
        experienceLevel,
        weightBand: band.weightBand,
        weightMinKg: band.weightMinKg,
        weightMaxKg: band.weightMaxKg,
        name: divisionDisplayName("MALE", band.label, experienceLevel),
        discipline: "No-Gi",
      });
    }
  }
  return seeds;
}

/** Public Superfight / card rules board: mirrors the posted No-Gi tournament sheet. */
export const EVENT_POINTS_RULES = {
  eventFormat: "No-Gi Grappling",
  safetyAndAuthenticity: {
    title: "Safety & Authenticity",
    body: "Rules created to ensure safety",
  },
  divisions: {
    title: "Divisions",
    beginner: { title: "Beginner", detail: "White Belts Only" },
    advanced: { title: "Intermediate", detail: "Blue & Purple Belts" },
  },
  matchFormat: {
    title: "Match format",
    total: "Total Match Time: 6 Minutes",
    items: [
      "First 3 Minutes – Submission Period",
      "Final 3 Minutes – Scoring Period",
      "Submission victories are valid throughout the entire match",
    ],
  },
  scoring: {
    title: "Match scoring system (active in final 3 minutes)",
    points: [
      { label: "Takedown", detail: "2 points" },
      { label: "Sweep", detail: "2 points" },
      { label: "Knee on belly", detail: "2 points" },
      { label: "Guard pass", detail: "3 points" },
      { label: "Mount", detail: "2 points" },
      { label: "Back control", detail: "3 points", note: "Hooks or Body Triangle" },
    ],
  },
  /** Intermediate (blue & purple). Key `advanced` kept for older call sites. */
  advanced: {
    title: "Intermediate division",
    subtitle: "Blue & Purple Belts",
    scoringTitle: "Match scoring system (active in final 3 minutes)",
    permittedTitle: "Permitted submissions",
    permitted: [
      "All Standard Chokes",
      "Armbar",
      "Kimura",
      "Americana",
      "Omoplata",
      "Straight Foot Lock (Straight Ankle Lock)",
      "Toe Hold",
      "Knee Bar",
      "Calf Slicer",
      "Flying Submissions",
      "Jumping Guard",
    ],
    prohibitedTitle: "Prohibited techniques",
    prohibited: ["Heel Hooks", "Neck Cranks", "Spine Cranks", "Twisters", "Slams"],
    points: [
      { label: "Takedown", detail: "2 points" },
      { label: "Sweep", detail: "2 points" },
      { label: "Knee on belly", detail: "2 points" },
      { label: "Mount", detail: "2 points" },
      { label: "Guard pass", detail: "3 points" },
      { label: "Back control", detail: "3 points" },
    ],
  },
  beginner: {
    title: "Beginner division",
    subtitle: "White Belts Only",
    permittedTitle: "Permitted submissions",
    permitted: [
      "All Standard Chokes",
      "Armbar",
      "Kimura",
      "Americana",
      "Omoplata",
      "Straight Foot Lock (Straight Ankle Lock)",
    ],
    prohibitedTitle: "Prohibited techniques",
    prohibited: [
      "Heel Hooks",
      "Toe Holds",
      "Knee Bars",
      "Calf Slicers",
      "Flying Submissions",
      "Jumping Guard",
      "Neck Cranks",
      "Spine Cranks",
      "Twisters",
      "Slams",
    ],
  },
  penalties: {
    title: "Penalties (-1 point each)",
    items: [
      "Deliberately leaving the competition area",
      "Unsportsmanlike conduct",
      "Failure to follow referee instructions",
      "Pulling guard without attacking",
      "Stalling or lack of engagement",
    ],
    warning:
      "A penalty point may be awarded for the above. Repeated violations may result in disqualification.",
  },
  matchOutcome: {
    title: "Match outcome",
    intro: "A competitor may win by:",
    endings: [
      "Submission",
      "Points",
      "Opponent Disqualification",
      "Referee Stoppage",
      "Opponent Withdrawal",
      "Referee Decision",
    ],
    tiebreaker:
      "In the event of a tied score, the decision will be based on: Activity | Positional Control | Submission Attempts.",
  },
  general: {
    title: "General rules",
    items: [
      "Rashguard & Grappling Shorts are mandatory",
      "No zippers, pockets or hard objects",
      "Referee decisions are final",
      "Athlete safety takes priority at all times",
      "Organizers reserve the right to merge divisions",
      "Road to Superfight match points: Gold +5, Silver +3, Bronze +2, competed (no medal) +1. Medals only count in brackets with at least 4 athletes",
      "Both semi-final losers place 3rd and each receive bronze (+2). Further ties: more match points in the semi, then longer time before the loss, then higher seed",
      "A weight class qualifies for Road to Superfight only with 8 or more athletes; top 2 earn the spot. If an athlete declines, is injured, or cannot make weight, the fight is offered to the third-best athlete in that weight class",
      "If an athlete cannot make the weight class they selected on the event day, no money is refunded, but they may change their weight class",
    ],
  },
  contact: {
    instagram: "up.n.roll",
    instagramUrl: "https://www.instagram.com/up.n.roll/",
    email: "info.upnroll@gmail.com",
    phone: "+91 7738719800",
    phoneTel: "+917738719800",
  },
  acknowledgement: {
    title: "Competitor acknowledgement",
    body: "By registering for the event, all competitors acknowledge that they have read, understood and agree to abide by the above rules and regulations. Participants accept all risks associated with combat sports.",
  },
  /** Kept for older call sites that only need a flat points list. */
  points: [
    { label: "Takedown", detail: "2 points" },
    { label: "Sweep", detail: "2 points" },
    { label: "Knee on belly", detail: "2 points" },
    { label: "Mount", detail: "2 points" },
    { label: "Guard pass", detail: "3 points" },
    { label: "Back control", detail: "3 points" },
  ],
  endings: ["Submission", "Points", "Disqualification", "Referee stoppage", "Withdrawal"],
  note:
    "6-minute matches: first 3 minutes no points, final 3 minutes scoring. Submissions valid throughout. Referee decision is final.",
} as const;

/** No-Gi tournament scoring config seeded onto the Jan 2027 event. */
export function noGiTournamentScoringRules() {
  return {
    configured: true,
    winByHighestScore: true,
    allowTies: false,
    points: [
      { code: "TAKEDOWN", label: "Takedown", points: 2 },
      { code: "SWEEP", label: "Sweep", points: 2 },
      { code: "KNEE_ON_BELLY", label: "Knee on belly", points: 2 },
      { code: "MOUNT", label: "Mount", points: 2 },
      { code: "GUARD_PASS", label: "Guard pass", points: 3 },
      { code: "BACK_CONTROL", label: "Back control", points: 3 },
    ],
    penalties: [
      { code: "LEAVE_AREA", label: "Deliberately leaving the competition area", pointsAgainst: 1 },
      { code: "UNSPORTSMANLIKE", label: "Unsportsmanlike conduct", pointsAgainst: 1 },
      { code: "REF_INSTRUCTIONS", label: "Failure to follow referee instructions", pointsAgainst: 1 },
      { code: "PULL_GUARD", label: "Pulling guard without attacking", pointsAgainst: 1 },
      { code: "STALLING", label: "Stalling or lack of engagement", pointsAgainst: 1 },
    ],
    outcomes: [
      { code: "SUBMISSION", label: "Submission", requiresExplicitWinner: true },
      { code: "POINTS", label: "Points", requiresExplicitWinner: false },
      { code: "REFEREE_DECISION", label: "Referee decision", requiresExplicitWinner: true },
      { code: "DQ", label: "Opponent disqualification", requiresExplicitWinner: true },
      { code: "REF_STOPPAGE", label: "Referee stoppage", requiresExplicitWinner: true },
      { code: "WITHDRAWAL", label: "Opponent withdrawal", requiresExplicitWinner: true },
    ],
  } as const;
}
