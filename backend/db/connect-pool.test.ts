import { describe, it, expect } from "vitest";
import { getMongoPoolOptions } from "./connect";

describe("getMongoPoolOptions", () => {
  it("uses serverless-safe defaults in production so multi-instance deploys stay inside Atlas limits", () => {
    const opts = getMongoPoolOptions({ NODE_ENV: "production" });
    expect(opts.maxPoolSize).toBe(5);
    expect(opts.minPoolSize).toBe(0);
    expect(opts.maxIdleTimeMS).toBe(30_000);
    expect(opts.waitQueueTimeoutMS).toBe(10_000);
    // 50 concurrent instances * 5 = 250 connections, leaving 250 headroom on a 500-connection M0/Flex tier.
    expect(opts.maxPoolSize * 50).toBeLessThanOrEqual(250);
  });

  it("respects explicit env overrides and clamps extreme values", () => {
    const custom = getMongoPoolOptions({
      NODE_ENV: "production",
      MONGODB_MAX_POOL_SIZE: "8",
      MONGODB_MIN_POOL_SIZE: "2",
      MONGODB_MAX_IDLE_TIME_MS: "45000",
      MONGODB_WAIT_QUEUE_TIMEOUT_MS: "8000",
    });
    expect(custom).toEqual({
      maxPoolSize: 8,
      minPoolSize: 2,
      maxIdleTimeMS: 45_000,
      waitQueueTimeoutMS: 8_000,
    });

    const clamped = getMongoPoolOptions({
      NODE_ENV: "production",
      MONGODB_MAX_POOL_SIZE: "999",
      MONGODB_MIN_POOL_SIZE: "999",
      MONGODB_MAX_IDLE_TIME_MS: "100",
      MONGODB_WAIT_QUEUE_TIMEOUT_MS: "50",
    });
    expect(clamped.maxPoolSize).toBe(50);
    expect(clamped.minPoolSize).toBe(50);
    expect(clamped.maxIdleTimeMS).toBe(5_000);
    expect(clamped.waitQueueTimeoutMS).toBe(1_000);
  });
});
