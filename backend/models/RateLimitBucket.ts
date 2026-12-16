import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Distributed rate-limit & progressive cooldown state stored in MongoDB with a TTL index
 * so limits work consistently across multiple serverless/backend instances.
 */
const rateLimitBucketSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true, default: 0 },
    windowStart: { type: Date, required: true, default: Date.now },
    consecutiveFailures: { type: Number, required: true, default: 0 },
    lockedUntil: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false }
);

rateLimitBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitBucketDoc = InferSchemaType<typeof rateLimitBucketSchema>;

export const RateLimitBucket: Model<RateLimitBucketDoc> =
  models.RateLimitBucket ?? model<RateLimitBucketDoc>("RateLimitBucket", rateLimitBucketSchema);
