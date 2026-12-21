/** Weight-class labels mirrored from backend divisionTaxonomy (client-safe). */
export const WOMEN_WEIGHT_BANDS = ["-55 kg", "-60 kg", "+60 kg"] as const;

export const MEN_WEIGHT_BANDS = ["-55 kg", "55-65 kg", "65-75 kg", "75-85 kg", "85+ kg"] as const;

export const WOMEN_WEIGHT_BAND_OPTIONS = [
  { value: "-55", label: "-55 kg" },
  { value: "-60", label: "-60 kg" },
  { value: "+60", label: "+60 kg" },
] as const;

export const MEN_WEIGHT_BAND_OPTIONS = [
  { value: "-55", label: "-55 kg" },
  { value: "55-65", label: "55-65 kg" },
  { value: "65-75", label: "65-75 kg" },
  { value: "75-85", label: "75-85 kg" },
  { value: "+85", label: "85+ kg" },
] as const;

export function weightBandsForGender(gender: string): readonly string[] {
  const g = gender.trim().toLowerCase();
  if (g === "female" || g === "women") return WOMEN_WEIGHT_BANDS;
  if (g === "male" || g === "men") return MEN_WEIGHT_BANDS;
  return [];
}

export function weightBandOptionsForGender(gender: string) {
  const g = gender.trim().toLowerCase();
  if (g === "female" || g === "women") return WOMEN_WEIGHT_BAND_OPTIONS;
  if (g === "male" || g === "men") return MEN_WEIGHT_BAND_OPTIONS;
  return null;
}

export function divisionGenderCode(gender: string): "MALE" | "FEMALE" | null {
  const g = gender.trim().toLowerCase();
  if (g === "male" || g === "men") return "MALE";
  if (g === "female" || g === "women") return "FEMALE";
  return null;
}

const MEN_CEILING: Record<number, string> = {
  55: "-55 kg",
  65: "55-65 kg",
  75: "65-75 kg",
  85: "75-85 kg",
};

const WOMEN_CEILING: Record<number, string> = {
  55: "-55 kg",
  60: "-60 kg",
  65: "-60 kg",
};

/**
 * Map stored profile / legacy division labels onto the current select bands.
 * e.g. "Men Intermediate −75 kg" → "65-75 kg", "Women 55-65 kg" → "-60 kg"
 */
export function normalizeWeightBand(raw: string, gender = ""): string {
  const value = raw.trim();
  if (!value) return "";
  const g = divisionGenderCode(gender);
  const bands = g === "FEMALE" ? WOMEN_WEIGHT_BANDS : g === "MALE" ? MEN_WEIGHT_BANDS : [...MEN_WEIGHT_BANDS, ...WOMEN_WEIGHT_BANDS];
  if ((bands as readonly string[]).includes(value)) return value;

  const ascii = value.replace(/[−–—]/g, "-");
  const isWomen = g === "FEMALE" || (!g && /\bwomen\b|\bfemale\b/i.test(ascii));

  const range = ascii.match(/(\d+)\s*-\s*(\d+)\s*kgs?/i) ?? ascii.match(/^(\d+)\s*-\s*(\d+)$/);
  if (range) {
    const low = Number(range[1]);
    const high = Number(range[2]);
    if (isWomen) {
      if (high <= 55) return "-55 kg";
      if (high <= 65) return "-60 kg";
      return "+60 kg";
    }
    const label = `${low}-${high} kg`;
    if ((bands as readonly string[]).includes(label)) return label;
  }

  const open =
    ascii.match(/\+\s*(\d+)\s*kgs?/i) ??
    ascii.match(/(\d+)\s*\+\s*(?:kgs?)?/i) ??
    ascii.match(/^\+\s*(\d+)$/);
  if (open) {
    const n = Number(open[1]);
    if (isWomen && (n === 60 || n === 65)) return "+60 kg";
    if (!isWomen && n >= 85) return "85+ kg";
    if ((bands as readonly string[]).includes(`+${n} kg`)) return `+${n} kg`;
    if ((bands as readonly string[]).includes(`${n}+ kg`)) return `${n}+ kg`;
  }

  const under = ascii.match(/-\s*(\d+)\s*kgs?/i) ?? ascii.match(/^-\s*(\d+)$/);
  if (under) {
    const n = Number(under[1]);
    const table = isWomen ? WOMEN_CEILING : MEN_CEILING;
    const mapped = table[n];
    if (mapped && (bands as readonly string[]).includes(mapped)) return mapped;
  }

  return "";
}
