import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Persists organiser-managed Superfight offers, post-announcement promotion decisions,
 * replacement offers to the 3rd-ranked athlete, and cancellation show-money rulings (Part 10).
 */
const superfightOfferSchema = new Schema(
  {
    seriesKey: { type: String, default: "default", trim: true, index: true },
    gender: { type: String, required: true, trim: true },
    weightBand: { type: String, required: true, trim: true },
    experienceLevel: { type: String, required: true, trim: true },
    promotedAthleteUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    originalOpponentUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    thirdRankedUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    opponentResponse: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "DECLINED"],
      required: true,
      default: "PENDING",
    },
    thirdRankedResponse: {
      type: String,
      enum: ["NOT_OFFERED", "PENDING", "ACCEPTED", "DECLINED", "UNAVAILABLE"],
      required: true,
      default: "NOT_OFFERED",
    },
    promotedShowMoneyMinorUnits: { type: Number, required: true, default: 0, min: 0 },
    opponentShowMoneyMinorUnits: { type: Number, required: true, default: 0, min: 0 },
    thirdRankedShowMoneyMinorUnits: { type: Number, required: true, default: 0, min: 0 },
    configuredWinnerBonusMinorUnits: { type: Number, default: null, min: 0 },
    status: {
      type: String,
      enum: ["PENDING_OPPONENT", "CONFIRMED", "OFFERED_TO_THIRD", "CONFIRMED_WITH_REPLACEMENT", "CANCELLED"],
      required: true,
      default: "PENDING_OPPONENT",
    },
    bonusAwarded: { type: Boolean, required: true, default: false },
    notes: { type: String, default: "", trim: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

superfightOfferSchema.index(
  { seriesKey: 1, gender: 1, weightBand: 1, experienceLevel: 1 },
  { unique: true }
);

export type SuperfightOfferDoc = InferSchemaType<typeof superfightOfferSchema>;

export const SuperfightOffer: Model<SuperfightOfferDoc> =
  models.SuperfightOffer ?? model<SuperfightOfferDoc>("SuperfightOffer", superfightOfferSchema);
