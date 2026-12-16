import { z } from "zod";

const yesNo = z.enum(["yes", "no"]);

function normalizeInstagramHandle(raw: string) {
  return raw.trim().replace(/^@+/, "").replace(/^instagram\.com\//i, "").replace(/^www\./i, "");
}

export const grapplerDetailsSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your full name as it appears on your ID.").max(80),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth."),
  age: z.coerce.number().int().min(5, "Enter your age.").max(80),
  gender: z.enum(["Male", "Female", "Other"]),
  mobile: z.string().trim().min(8, "Enter a mobile number.").max(20),
  nationality: z.string().trim().min(2, "Enter your nationality.").max(60),
  cityState: z.string().trim().min(2, "Enter your city and state.").max(80),
  emergencyContactName: z.string().trim().min(2, "Enter an emergency contact name.").max(80),
  emergencyContactMobile: z.string().trim().min(8, "Enter an emergency contact number.").max(20),
  emergencyRelationship: z.string().trim().max(40).default(""),
  bloodGroup: z.string().trim().min(1, "Enter your blood group.").max(8),
  instagramHandle: z
    .string()
    .trim()
    .min(1, "Enter your Instagram ID.")
    .max(60, "Instagram ID is too long.")
    .transform(normalizeInstagramHandle)
    .refine((value) => /^[A-Za-z0-9._]{1,30}$/.test(value), "Enter a valid Instagram username."),
  academy: z.string().trim().min(2, "Enter your academy or team.").max(80),
  headCoach: z.string().trim().min(2, "Enter your coach.").max(80),
  beltRank: z.enum(["White", "Blue", "Purple"], { message: "Select White, Blue, or Purple." }),
  combatClassification: z.enum(["GRAPPLER", "AMATEUR_MMA", "PRO_MMA"]).optional().default("GRAPPLER"),
  yearsTraining: z.coerce.number().min(0, "Enter years training.").max(60),
  pastRecord: z
    .string()
    .trim()
    .min(1, "Enter past grappling wins, or wins-losses.")
    .regex(/^\d{1,3}(\s*-\s*\d{1,3})?$/, "Enter a number (e.g. 3) or wins-losses (e.g. 0-1)."),
  weightDivision: z.string().trim().min(1, "Select your weight class.").max(40),
  heardAbout: z.string().trim().min(2, "Tell us how you heard about Up ’n Roll.").max(120),
  hasMedicalCondition: yesNo,
  medicalConditionDetail: z.string().trim().max(300).optional().default(""),
  hasAllergies: yesNo,
  allergiesDetail: z.string().trim().max(300).optional().default(""),
  takingMedication: yesNo,
  medicallyFit: yesNo,
});

export type GrapplerDetails = z.infer<typeof grapplerDetailsSchema>;

/** Account sign-up stays light. Full grappler details are collected on event registration. */
export const registerSchema = z.object({
  displayName: z.string().trim().min(2, "Enter your full name.").max(80),
  mobile: z.string().trim().min(8, "Enter a mobile number.").max(20),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .max(200)
    .regex(/[A-Za-z]/, "Password must include a letter.")
    .regex(/[0-9]/, "Password must include a number."),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export function ageFromDob(iso: string, today = new Date()): number {
  const dob = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return -1;
  let age = today.getFullYear() - dob.getFullYear();
  const month = today.getMonth() - dob.getMonth();
  if (month < 0 || (month === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

export function isMinorAge(age: number) {
  return Number.isFinite(age) && age >= 0 && age < 18;
}

export type BeltRank = "White" | "Blue" | "Purple";
export type DivisionExperience = "BEGINNER" | "INTERMEDIATE";

/** Beginner = white only; Intermediate = blue or purple. */
export function beltsForExperience(level: DivisionExperience | "" | undefined): BeltRank[] {
  if (level === "BEGINNER") return ["White"];
  if (level === "INTERMEDIATE") return ["Blue", "Purple"];
  return ["White", "Blue", "Purple"];
}

export function beltMatchesExperience(belt: string, level: DivisionExperience | "" | undefined): boolean {
  if (!level) return true;
  return beltsForExperience(level).includes(belt as BeltRank);
}

export function formGenderToDivisionGender(gender: string): "MALE" | "FEMALE" | "" {
  if (gender === "Male") return "MALE";
  if (gender === "Female") return "FEMALE";
  return "";
}

export function grapplerFieldIssues(
  data: Pick<
    GrapplerDetails,
    | "dateOfBirth"
    | "age"
    | "hasMedicalCondition"
    | "medicalConditionDetail"
    | "hasAllergies"
    | "allergiesDetail"
    | "medicallyFit"
  > & { agree?: string; parentalConsent?: string },
  options?: { requireAgree?: boolean; requireParentalConsent?: boolean }
): Record<string, string[]> {
  const issues: Record<string, string[]> = {};
  const add = (path: string, message: string) => {
    issues[path] = [message];
  };

  const dob = new Date(`${data.dateOfBirth}T00:00:00`);
  if (Number.isNaN(dob.getTime())) add("dateOfBirth", "Enter a real date of birth.");
  else if (dob.getTime() > Date.now()) add("dateOfBirth", "Date of birth cannot be in the future.");
  else if (Math.abs(ageFromDob(data.dateOfBirth) - data.age) > 1) add("age", "Age should match the date of birth.");

  if (data.hasMedicalCondition === "yes" && !data.medicalConditionDetail.trim()) {
    add("medicalConditionDetail", "Describe the condition or injury.");
  }
  if (data.hasAllergies === "yes" && !data.allergiesDetail.trim()) {
    add("allergiesDetail", "Describe the allergy.");
  }
  if (data.medicallyFit !== "yes") add("medicallyFit", "You need to be medically fit to compete.");
  if (options?.requireAgree && data.agree !== "yes") {
    add("agree", "Agree to the terms before creating an account.");
  }
  if (options?.requireParentalConsent && data.parentalConsent !== "yes") {
    add("parentalConsent", "A parent or guardian must confirm consent for athletes under 18.");
  }
  return issues;
}

export function grapplerFromForm(formData: FormData) {
  return {
    displayName: formData.get("displayName"),
    dateOfBirth: formData.get("dateOfBirth"),
    age: formData.get("age"),
    gender: formData.get("gender"),
    mobile: formData.get("mobile"),
    nationality: formData.get("nationality"),
    cityState: formData.get("cityState"),
    emergencyContactName: formData.get("emergencyContactName"),
    emergencyContactMobile: formData.get("emergencyContactMobile"),
    emergencyRelationship: formData.get("emergencyRelationship") ?? "",
    bloodGroup: formData.get("bloodGroup") ?? "",
    instagramHandle: formData.get("instagramHandle") ?? "",
    academy: formData.get("academy"),
    headCoach: formData.get("headCoach"),
    beltRank: formData.get("beltRank"),
    combatClassification: formData.get("combatClassification") || "GRAPPLER",
    yearsTraining: formData.get("yearsTraining"),
    pastRecord: formData.get("pastRecord"),
    weightDivision: formData.get("weightDivision"),
    heardAbout: formData.get("heardAbout"),
    hasMedicalCondition: formData.get("hasMedicalCondition"),
    medicalConditionDetail: formData.get("medicalConditionDetail") ?? "",
    hasAllergies: formData.get("hasAllergies"),
    allergiesDetail: formData.get("allergiesDetail") ?? "",
    takingMedication: formData.get("takingMedication"),
    medicallyFit: formData.get("medicallyFit"),
  };
}

/** Snapshot form strings so a failed save can re-fill the same fields (React resets forms after actions). */
export function grapplerDefaultsFromForm(formData: FormData) {
  const raw = grapplerFromForm(formData);
  return {
    displayName: String(raw.displayName ?? ""),
    dateOfBirth: String(raw.dateOfBirth ?? ""),
    age: String(raw.age ?? ""),
    gender: String(raw.gender ?? ""),
    mobile: String(raw.mobile ?? ""),
    nationality: String(raw.nationality ?? ""),
    cityState: String(raw.cityState ?? ""),
    emergencyContactName: String(raw.emergencyContactName ?? ""),
    emergencyContactMobile: String(raw.emergencyContactMobile ?? ""),
    emergencyRelationship: String(raw.emergencyRelationship ?? ""),
    bloodGroup: String(raw.bloodGroup ?? ""),
    instagramHandle: String(raw.instagramHandle ?? ""),
    academy: String(raw.academy ?? ""),
    headCoach: String(raw.headCoach ?? ""),
    beltRank: String(raw.beltRank ?? ""),
    combatClassification: String(raw.combatClassification ?? "GRAPPLER"),
    yearsTraining: String(raw.yearsTraining ?? ""),
    pastRecord: String(raw.pastRecord ?? ""),
    weightDivision: String(raw.weightDivision ?? ""),
    heardAbout: String(raw.heardAbout ?? ""),
    hasMedicalCondition: String(raw.hasMedicalCondition ?? ""),
    medicalConditionDetail: String(raw.medicalConditionDetail ?? ""),
    hasAllergies: String(raw.hasAllergies ?? ""),
    allergiesDetail: String(raw.allergiesDetail ?? ""),
    takingMedication: String(raw.takingMedication ?? ""),
    medicallyFit: String(raw.medicallyFit ?? ""),
  };
}

/** Wins from "3" or wins-losses like "0-1" / "12-4". */
function careerWinsFromPastRecord(pastRecord: string): number {
  const trimmed = pastRecord.trim();
  const wl = trimmed.match(/^(\d{1,3})\s*-\s*\d{1,3}$/);
  if (wl) return Math.min(500, Number(wl[1]));
  const winsOnly = trimmed.match(/^(\d{1,3})$/);
  if (winsOnly) return Math.min(500, Number(winsOnly[1]));
  return 0;
}

export function toProfileFields(data: GrapplerDetails) {
  return {
    displayName: data.displayName,
    dateOfBirth: data.dateOfBirth,
    age: data.age,
    gender: data.gender,
    mobile: data.mobile,
    nationality: data.nationality,
    cityState: data.cityState,
    emergencyContactName: data.emergencyContactName,
    emergencyContactMobile: data.emergencyContactMobile,
    emergencyRelationship: data.emergencyRelationship,
    bloodGroup: data.bloodGroup,
    instagramHandle: data.instagramHandle,
    academy: data.academy,
    gym: data.academy,
    headCoach: data.headCoach,
    beltRank: data.beltRank,
    combatClassification: data.combatClassification ?? "GRAPPLER",
    yearsTraining: data.yearsTraining,
    pastRecord: data.pastRecord,
    careerWins: careerWinsFromPastRecord(data.pastRecord),
    weightDivision: data.weightDivision,
    heardAbout: data.heardAbout,
    hasMedicalCondition: data.hasMedicalCondition === "yes",
    medicalConditionDetail: data.hasMedicalCondition === "yes" ? (data.medicalConditionDetail ?? "") : "",
    hasAllergies: data.hasAllergies === "yes",
    allergiesDetail: data.hasAllergies === "yes" ? (data.allergiesDetail ?? "") : "",
    takingMedication: data.takingMedication === "yes",
    medicallyFit: true,
  };
}
