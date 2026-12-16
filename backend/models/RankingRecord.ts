import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * One row per fighter per ranking scope (gender + weight class + experience level).
 * Points come from event placements (Gold 5 / Silver 3 / Bronze 2 / competed 1).
 */
const rankingRecordSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scope: {
      type: String,
      enum: ["GLOBAL", "DIVISION_WEIGHT"],
      required: true,
      default: "DIVISION_WEIGHT",
    },
    gender: { type: String, default: "", trim: true },
    weightBand: { type: String, default: "", trim: true },
    experienceLevel: { type: String, default: "", trim: true },
    wins: { type: Number, required: true, default: 0 },
    losses: { type: Number, required: true, default: 0 },
    /** Sum of placement points across events in this scope. */
    points: { type: Number, required: true, default: 0 },
    /** Tie-break: sum of the athlete's best two event scores in this scope. */
    bestTwoPoints: { type: Number, required: true, default: 0 },
    eventCount: { type: Number, required: true, default: 0 },
    carriedPoints: { type: Number, required: true, default: 0 },
    superfightEligibleByPromotion: { type: Boolean, required: true, default: true },
    superfightIneligibleReason: { type: String, default: "" },
    totalFeesPaidMinorUnits: { type: Number, required: true, default: 0 },
    /** Transparent event-by-event point breakdown for admin & athlete inspection (Part 8). */
    pointsBreakdown: { type: [Schema.Types.Mixed], default: [] },
    calculationVersion: { type: Number, required: true, default: 1 },
    computedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

rankingRecordSchema.index(
  { userId: 1, gender: 1, weightBand: 1, experienceLevel: 1 },
  { unique: true }
);
rankingRecordSchema.index({ gender: 1, weightBand: 1, experienceLevel: 1, points: -1, bestTwoPoints: -1, wins: -1 });
rankingRecordSchema.index({ points: -1, bestTwoPoints: -1, wins: -1 });

export type RankingRecordDoc = InferSchemaType<typeof rankingRecordSchema>;

export const RankingRecord: Model<RankingRecordDoc> =
  models.RankingRecord ?? model<RankingRecordDoc>("RankingRecord", rankingRecordSchema);
