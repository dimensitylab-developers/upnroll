import { describe, expect, it } from "vitest";
import { assertDivisionEligibility } from "./registrationEligibility";

describe("registrationEligibility (Part 3: Amateur & Pro MMA rules)", () => {
  it("allows Amateur MMA white belts in Beginner division", () => {
    expect(() =>
      assertDivisionEligibility(
        { gender: "MALE", experienceLevel: "BEGINNER" },
        { gender: "Male", beltRank: "White", combatClassification: "AMATEUR_MMA" }
      )
    ).not.toThrow();
  });

  it("blocks Pro MMA fighters from Beginner division even if they hold a White belt", () => {
    expect(() =>
      assertDivisionEligibility(
        { gender: "MALE", experienceLevel: "BEGINNER" },
        { gender: "Male", beltRank: "White", combatClassification: "PRO_MMA" }
      )
    ).toThrow(/Professional MMA fighters must compete in the Intermediate division/i);
  });

  it("allows Pro MMA fighters in Intermediate division regardless of BJJ belt rank", () => {
    expect(() =>
      assertDivisionEligibility(
        { gender: "MALE", experienceLevel: "INTERMEDIATE" },
        { gender: "Male", beltRank: "White", combatClassification: "PRO_MMA" }
      )
    ).not.toThrow();
  });

  it("blocks regular White belt grapplers from Intermediate division", () => {
    expect(() =>
      assertDivisionEligibility(
        { gender: "MALE", experienceLevel: "INTERMEDIATE" },
        { gender: "Male", beltRank: "White", combatClassification: "GRAPPLER" }
      )
    ).toThrow(/Intermediate divisions are for blue\/purple belts/i);
  });

  it("still enforces gender matching for Pro MMA fighters", () => {
    expect(() =>
      assertDivisionEligibility(
        { gender: "FEMALE", experienceLevel: "INTERMEDIATE" },
        { gender: "Male", beltRank: "Blue", combatClassification: "PRO_MMA" }
      )
    ).toThrow(/does not match your gender/i);
  });
});
