import { describe, it, expect } from "vitest";
import {
  ageFromDob,
  beltMatchesExperience,
  grapplerDetailsSchema,
  grapplerFieldIssues,
  registerSchema,
} from "@/features/fighters/grappler-schema";
import { loginSchema } from "./schemas";
import { WAIVER_CLAUSES } from "@/features/fighters/waiver";
import { STARTER_FAQS } from "@/server/content/starterFaqs";

const dob = "1998-04-12";

function validSignup(overrides: Record<string, unknown> = {}) {
  return {
    displayName: "Rhea Kolhapure",
    mobile: "9876543210",
    email: "Rhea@Example.com",
    password: "correct-horse-1",
    ...overrides,
  };
}

function validGrappler(overrides: Record<string, unknown> = {}) {
  return {
    displayName: "Rhea Kolhapure",
    dateOfBirth: dob,
    age: ageFromDob(dob),
    gender: "Female",
    mobile: "9876543210",
    nationality: "Indian",
    cityState: "Mumbai, Maharashtra",
    emergencyContactName: "Anil Kolhapure",
    emergencyContactMobile: "9876543211",
    emergencyRelationship: "Father",
    bloodGroup: "O+",
    instagramHandle: "rhea.rolls",
    academy: "Roll House",
    headCoach: "Suketu Bhuva",
    beltRank: "Blue",
    yearsTraining: 4,
    pastRecord: "2-1",
    weightDivision: "-65 kg",
    heardAbout: "Instagram",
    hasMedicalCondition: "no",
    medicalConditionDetail: "",
    hasAllergies: "no",
    allergiesDetail: "",
    takingMedication: "no",
    medicallyFit: "yes",
    ...overrides,
  };
}

describe("registerSchema", () => {
  it("accepts a short account signup", () => {
    const result = registerSchema.safeParse(validSignup());
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("rhea@example.com");
  });

  it("rejects a short password", () => {
    const result = registerSchema.safeParse(validSignup({ password: "short1" }));
    expect(result.success).toBe(false);
  });

  it("rejects a password without a number", () => {
    const result = registerSchema.safeParse(validSignup({ password: "allletters" }));
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = registerSchema.safeParse(validSignup({ email: "not-an-email" }));
    expect(result.success).toBe(false);
  });
});

describe("grapplerDetailsSchema", () => {
  it("accepts a complete grappler form with identity proof fields omitted from schema", () => {
    const result = grapplerDetailsSchema.safeParse(validGrappler());
    expect(result.success).toBe(true);
  });

  it("requires Instagram", () => {
    const result = grapplerDetailsSchema.safeParse(validGrappler({ instagramHandle: "" }));
    expect(result.success).toBe(false);
  });

  it("rejects free-text belt ranks", () => {
    const result = grapplerDetailsSchema.safeParse(validGrappler({ beltRank: "Brown" }));
    expect(result.success).toBe(false);
  });

  it("maps belt eligibility to experience levels", () => {
    expect(beltMatchesExperience("White", "BEGINNER")).toBe(true);
    expect(beltMatchesExperience("Blue", "BEGINNER")).toBe(false);
    expect(beltMatchesExperience("Purple", "INTERMEDIATE")).toBe(true);
  });

  it("requires a medical detail when the answer is yes", () => {
    const parsed = grapplerDetailsSchema.safeParse(validGrappler({ hasMedicalCondition: "yes", medicalConditionDetail: "" }));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(grapplerFieldIssues(parsed.data).medicalConditionDetail).toBeTruthy();
  });
});

describe("client requirement copy", () => {
  it("keeps mouthguard compulsory without sponsor-buy wording", () => {
    const joined = [...WAIVER_CLAUSES, ...STARTER_FAQS.map((f) => f.answer)].join(" ");
    expect(joined).toMatch(/mouthguard/i);
    expect(joined).not.toMatch(/mouthguard sponsor/i);
    expect(joined).not.toMatch(/buy one from the mouthguard/i);
  });
});

describe("loginSchema", () => {
  it("accepts valid credentials shape", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
  });

  it("rejects an empty password", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
  });
});
