import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  AUTH_ACCOUNT_LIMITS,
  AUTH_IP_CEILINGS,
  checkAuthRateLimit,
  checkRateLimit,
  cooldownSecondsForFailures,
  recordAuthFailureInMemory,
  resetAllInMemoryRateLimits,
  resetAuthFailuresInMemory,
} from "./rateLimit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetAllInMemoryRateLimits();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows the first several attempts for a fresh key", () => {
    const key = `test-${Math.random()}`;
    for (let i = 0; i < 10; i++) {
      expect(checkRateLimit(key).allowed).toBe(true);
    }
  });

  it("blocks after the bucket is exhausted", () => {
    const key = `test-${Math.random()}`;
    for (let i = 0; i < 10; i++) checkRateLimit(key);
    const result = checkRateLimit(key);
    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("tracks independent keys independently", () => {
    const keyA = `a-${Math.random()}`;
    const keyB = `b-${Math.random()}`;
    for (let i = 0; i < 10; i++) checkRateLimit(keyA);
    expect(checkRateLimit(keyA).allowed).toBe(false);
    expect(checkRateLimit(keyB).allowed).toBe(true);
  });

  it("refills tokens over time", () => {
    vi.useFakeTimers();
    const key = `refill-${Math.random()}`;
    for (let i = 0; i < 10; i++) checkRateLimit(key);
    expect(checkRateLimit(key).allowed).toBe(false);

    vi.advanceTimersByTime(61_000);
    expect(checkRateLimit(key).allowed).toBe(true);
  });
});

describe("checkAuthRateLimit — shared venue Wi-Fi & brute-force protection", () => {
  beforeEach(() => {
    resetAllInMemoryRateLimits();
  });

  it("allows 200 distinct athletes behind one shared venue Wi-Fi IP to log in simultaneously", () => {
    const venueIp = "203.0.113.42";
    const now = 1_750_000_000_000;
    for (let i = 1; i <= 200; i++) {
      const res = checkAuthRateLimit({
        action: "login",
        ip: venueIp,
        accountKey: `athlete${i}@example.com`,
        now,
      });
      expect(res.allowed).toBe(true);
    }
  });

  it("blocks brute-force attempts against a single account while leaving other venue users unaffected", () => {
    const venueIp = "203.0.113.42";
    const now = 1_750_000_000_000;
    const limit = AUTH_ACCOUNT_LIMITS.login.maxRequests;

    for (let i = 0; i < limit; i++) {
      expect(checkAuthRateLimit({ action: "login", ip: venueIp, accountKey: "victim@example.com", now }).allowed).toBe(
        true
      );
    }
    const blocked = checkAuthRateLimit({ action: "login", ip: venueIp, accountKey: "victim@example.com", now });
    expect(blocked.allowed).toBe(false);
    expect(blocked.scope).toBe("account");

    // Another athlete on the exact same venue Wi-Fi is still allowed.
    const other = checkAuthRateLimit({ action: "login", ip: venueIp, accountKey: "teammate@example.com", now });
    expect(other.allowed).toBe(true);
  });

  it("applies progressive cooldowns on repeated failures and resets cleanly on success", () => {
    const venueIp = "198.51.100.7";
    const t0 = 1_750_000_000_000;
    expect(cooldownSecondsForFailures(3)).toBe(0);
    expect(cooldownSecondsForFailures(4)).toBe(15);
    expect(cooldownSecondsForFailures(5)).toBe(30);
    expect(cooldownSecondsForFailures(6)).toBe(60);

    for (let i = 0; i < 4; i++) {
      recordAuthFailureInMemory("login", "target@example.com", t0);
    }
    const locked = checkAuthRateLimit({ action: "login", ip: venueIp, accountKey: "target@example.com", now: t0 + 1000 });
    expect(locked.allowed).toBe(false);
    expect(locked.scope).toBe("account");
    expect(locked.retryAfterSeconds).toBeGreaterThanOrEqual(13);

    // After cooldown expires or after successful login reset, access resumes.
    resetAuthFailuresInMemory("login", "target@example.com");
    const unlocked = checkAuthRateLimit({ action: "login", ip: venueIp, accountKey: "target@example.com", now: t0 + 2000 });
    expect(unlocked.allowed).toBe(true);
  });

  it("caps massive single-IP floods beyond the shared venue ceiling", () => {
    const floodIp = "198.51.100.99";
    const now = 1_750_000_000_000;
    const cap = AUTH_IP_CEILINGS.login.maxRequests;

    for (let i = 0; i < cap; i++) {
      expect(checkAuthRateLimit({ action: "login", ip: floodIp, accountKey: `bot${i}@spam.test`, now }).allowed).toBe(
        true
      );
    }
    const overflow = checkAuthRateLimit({ action: "login", ip: floodIp, accountKey: "bot-over@spam.test", now });
    expect(overflow.allowed).toBe(false);
    expect(overflow.scope).toBe("ip");
  });
});
