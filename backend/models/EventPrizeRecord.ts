import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Tracks ₹5,000 per-division event cash prize eligibility and organiser payout approval
 * separately from medal points and Superfight qualification (Part 11).
 */
const eventPrizeRecordSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true, index: true },
    divisionId: { type: Schema.Types.ObjectId, ref: "Division", required: true },
    winnerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    winnerRegistrationId: { type: Schema.Types.ObjectId, ref: "Registration", required: true },
    divisionAthleteCount: { type: Number, required: true, min: 0 },
    amountMinorUnits: { type: Number, required: true, default: 500_000, min: 0 },
    eligible: { type: Boolean, required: true, default: false },
    status: {
      type: String,
      enum: ["INELIGIBLE", "PENDING_APPROVAL", "APPROVED", "PAID"],
      required: true,
      default: "PENDING_APPROVAL",
    },
    reason: { type: String, default: "" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

eventPrizeRecordSchema.index({ eventId: 1, divisionId: 1 }, { unique: true });

export type EventPrizeRecordDoc = InferSchemaType<typeof eventPrizeRecordSchema>;

export const EventPrizeRecord: Model<EventPrizeRecordDoc> =
  models.EventPrizeRecord ?? model<EventPrizeRecordDoc>("EventPrizeRecord", eventPrizeRecordSchema);
