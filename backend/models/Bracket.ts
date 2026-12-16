import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const BRACKET_FORMATS = ["SINGLE_ELIMINATION", "ROUND_ROBIN"] as const;
export const BRACKET_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export const BYE_POLICIES = ["TOP_SEED", "ORGANISER_REVIEW", "BALANCED_SPREAD"] as const;

const byeAssignmentSchema = new Schema(
  {
    round: { type: Number, required: true },
    order: { type: Number, required: true },
    recipientRegistrationId: { type: Schema.Types.ObjectId, ref: "Registration", required: true },
    seedNumber: { type: Number, required: true, default: 0 },
    reason: { type: String, default: "" },
  },
  { _id: false }
);

const bracketSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    divisionId: { type: Schema.Types.ObjectId, ref: "Division", required: true, unique: true },
    format: { type: String, enum: BRACKET_FORMATS, required: true, default: "SINGLE_ELIMINATION" },
    seed: { type: Number, required: true },
    participantRegistrationIds: { type: [Schema.Types.ObjectId], default: [] },
    roundsCount: { type: Number, required: true },
    status: { type: String, enum: BRACKET_STATUSES, required: true, default: "DRAFT" },
    version: { type: Number, required: true, default: 1 },
    /** Organiser-configurable BYE allocation audit trail (Part 6). */
    byePolicy: { type: String, enum: BYE_POLICIES, required: true, default: "TOP_SEED" },
    byeAssignments: { type: [byeAssignmentSchema], default: [] },
    byeApprovedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    byeApprovedAt: { type: Date, default: null },
    /** Transparent record of teammate-separation & fair seeding outcome (Part 4). */
    seedingSummary: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

export type BracketDoc = InferSchemaType<typeof bracketSchema>;

export const Bracket: Model<BracketDoc> = models.Bracket ?? model<BracketDoc>("Bracket", bracketSchema);
