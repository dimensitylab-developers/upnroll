import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const grapplerProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    displayName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    gym: { type: String, default: "", trim: true },
    discipline: { type: String, default: "", trim: true },
    dateOfBirth: { type: String, default: "", trim: true },
    age: { type: Number, default: 0 },
    gender: { type: String, default: "", trim: true },
    mobile: { type: String, default: "", trim: true },
    nationality: { type: String, default: "", trim: true },
    // Aadhaar number (legacy), Aadhaar card image, medical answers, and the
    // passport photo stay off public pages.
    aadhaar: { type: String, default: "", trim: true },
    /** Private storage key for Aadhaar card image  never expose on public pages. */
    aadhaarImageKey: { type: String, default: "", trim: true },
    /** Private storage key for signed parental consent (minors under 18). */
    parentalConsentImageKey: { type: String, default: "", trim: true },
    cityState: { type: String, default: "", trim: true },
    emergencyContactName: { type: String, default: "", trim: true },
    emergencyContactMobile: { type: String, default: "", trim: true },
    emergencyRelationship: { type: String, default: "", trim: true },
    bloodGroup: { type: String, default: "", trim: true },
    /** Instagram handle without leading @  required on grappler forms. */
    instagramHandle: { type: String, default: "", trim: true },
    photoKey: { type: String, default: "", trim: true },
    academy: { type: String, default: "", trim: true },
    headCoach: { type: String, default: "", trim: true },
    beltRank: { type: String, default: "", trim: true },
    yearsTraining: { type: Number, default: 0 },
    /** Free-text past competition record shown on the grappler form. */
    pastRecord: { type: String, default: "", trim: true },
    /** Career wins: seeding matrix field for brackets (derived from pastRecord when possible). */
    careerWins: { type: Number, default: 0, min: 0 },
    weightDivision: { type: String, default: "", trim: true },
    heardAbout: { type: String, default: "", trim: true },
    hasMedicalCondition: { type: Boolean, default: false },
    medicalConditionDetail: { type: String, default: "", trim: true },
    hasAllergies: { type: Boolean, default: false },
    allergiesDetail: { type: String, default: "", trim: true },
    takingMedication: { type: Boolean, default: false },
    medicallyFit: { type: Boolean, default: false },
    waiverAcceptedAt: { type: Date },
  },
  { timestamps: true }
);

grapplerProfileSchema.index({ createdAt: -1 });
grapplerProfileSchema.index({ displayName: 1 });

export type GrapplerProfileDoc = InferSchemaType<typeof grapplerProfileSchema>;
/** @deprecated Prefer GrapplerProfileDoc */
export type FighterProfileDoc = GrapplerProfileDoc;

/**
 * Canonical model name GrapplerProfile.
 * Collection stays `fighterprofiles` until you run
 * `scripts/migrate-fighter-to-grappler.ts` and then flip this third arg to
 * `"grapplerprofiles"`.
 */
export const GrapplerProfile: Model<GrapplerProfileDoc> =
  (models.GrapplerProfile as Model<GrapplerProfileDoc> | undefined) ??
  (models.FighterProfile as Model<GrapplerProfileDoc> | undefined) ??
  model<GrapplerProfileDoc>("GrapplerProfile", grapplerProfileSchema, "fighterprofiles");

/** Alias so fighterService and other imports keep compiling. */
export const FighterProfile = GrapplerProfile;
