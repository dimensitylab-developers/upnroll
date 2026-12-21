import { describe, expect, it } from "vitest";
import { MEN_WEIGHT_BANDS, WOMEN_WEIGHT_BANDS, normalizeWeightBand, weightBandsForGender } from "./weight-bands";

describe("normalizeWeightBand", () => {
  it("keeps men and women weight bands separate", () => {
    expect(weightBandsForGender("Male")).toEqual(MEN_WEIGHT_BANDS);
    expect(weightBandsForGender("Female")).toEqual(WOMEN_WEIGHT_BANDS);
    expect(WOMEN_WEIGHT_BANDS).toEqual(["-55 kg", "-60 kg", "+60 kg"]);
    expect(MEN_WEIGHT_BANDS).toEqual(["-55 kg", "55-65 kg", "65-75 kg", "75-85 kg", "85+ kg"]);
    expect(weightBandsForGender("")).toEqual([]);
  });

  it("keeps modern band labels", () => {
    expect(normalizeWeightBand("65-75 kg", "Male")).toBe("65-75 kg");
    expect(normalizeWeightBand("85+ kg", "Male")).toBe("85+ kg");
    expect(normalizeWeightBand("-55 kg", "Female")).toBe("-55 kg");
    expect(normalizeWeightBand("-60 kg", "Female")).toBe("-60 kg");
    expect(normalizeWeightBand("+60 kg", "Female")).toBe("+60 kg");
  });

  it("maps legacy division names onto current bands", () => {
    expect(normalizeWeightBand("Men Intermediate −75 kg", "Male")).toBe("65-75 kg");
    expect(normalizeWeightBand("Women Beginner -55 kg", "Female")).toBe("-55 kg");
    expect(normalizeWeightBand("Women 55-65 kg", "Female")).toBe("-60 kg");
    expect(normalizeWeightBand("Women +65 kg", "Female")).toBe("+60 kg");
    expect(normalizeWeightBand("Men +85 kg", "Male")).toBe("85+ kg");
  });

  it("returns empty for unknown legacy labels", () => {
    expect(normalizeWeightBand("Lightweight", "Male")).toBe("");
    expect(normalizeWeightBand("Welterweight", "Male")).toBe("");
  });
});
