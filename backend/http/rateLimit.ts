/**
 * Dual-layer venue-safe rate limiter (account-scoped + high-ceiling shared-IP)
 * with progressive cooldowns and MongoDB-backed distributed storage across instances.
 *
 * Why dual-layer?
 * At live grappling events, 200+ athletes share a single venue Wi-Fi public IP.
 * - Per-account buckets strictly stop brute-force / credential-stuffing on any single email/judge ID
 *   with progressive cooldowns (15s → 30s → 60s → 300s).
 * - Per-IP buckets use a high shared-Wi-Fi ceiling (300/min) so hundreds of distinct legitimate
 *   athletes on the same venue Wi-Fi are never locked out, while raw floods are still blocked.
 */

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds?: number;
  scope?: "account" | "ip" | "key";
};

export type AuthRateLimitAction = "login" | "register" | "verify" | "resend" | "judge-login";

type Bucket = { tokens: number; lastRefillAt: number };
type FailureRecord = { consecutiveFailures: number; lockedUntil: number };

const buckets = new Map<string, Bucket>();
const failureRecords = new Map<string, FailureRecord>();

const DEFAULT_MAX_TOKENS = 10;
const REFILL_INTERVAL_MS = 60_000;

/** Per-account burst per minute (protects individual accounts against brute force). */
export const AUTH_ACCOUNT_LIMITS: Record<AuthRateLimitAction, { maxRequests: number; windowMs: number }> = {
  login: { maxRequests: 8, windowMs: 60_000 },
  register: { maxRequests: 6, windowMs: 60_000 },
  verify: { maxRequests: 10, windowMs: 60_000 },
  resend: { maxRequests: 5, windowMs: 60_000 },
  "judge-login": { maxRequests: 8, windowMs: 60_000 },
};

/**
 * Venue-safe shared-IP ceiling per minute across all distinct accounts.
 * Allows hundreds of athletes on shared tournament Wi-Fi while blocking raw floods.
 */
export const AUTH_IP_CEILINGS: Record<AuthRateLimitAction, { maxRequests: number; windowMs: number }> = {
  login: { maxRequests: 300, windowMs: 60_000 },
  register: { maxRequests: 250, windowMs: 60_000 },
  verify: { maxRequests: 300, windowMs: 60_000 },
  resend: { maxRequests: 200, windowMs: 60_000 },
  "judge-login": { maxRequests: 200, windowMs: 60_000 },
};

const PROGRESSIVE_COOLDOWN_SECONDS = [0, 0, 0, 0, 15, 30, 60, 180, 300] as const;

export function cooldownSecondsForFailures(consecutiveFailures: number): number {
  if (consecutiveFailures <= 0) return 0;
  const idx = Math.min(consecutiveFailures, PROGRESSIVE_COOLDOWN_SECONDS.length - 1);
  return PROGRESSIVE_COOLDOWN_SECONDS[idx] ?? 300;
}

function consumeInMemoryToken(key: string, maxTokens: number, windowMs: number, now = Date.now()): RateLimitResult {
  const bucket = buckets.get(key) ?? { tokens: maxTokens, lastRefillAt: now };
  const elapsed = now - bucket.lastRefillAt;
  const refilled = Math.floor((elapsed / windowMs) * maxTokens);
  if (refilled > 0) {
    bucket.tokens = Math.min(maxTokens, bucket.tokens + refilled);
    bucket.lastRefillAt = now;
  }

  if (bucket.tokens <= 0) {
    buckets.set(key, bucket);
    const msPerToken = windowMs / maxTokens;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(msPerToken / 1000)) };
  }

  bucket.tokens -= 1;
  buckets.set(key, bucket);
  pruneRateLimitBuckets(now);
  return { allowed: true };
}

/** Legacy synchronous single-key token bucket (preserved for backward compatibility & tests). */
export function checkRateLimit(key: string, options?: { maxTokens?: number; windowMs?: number; now?: number }): RateLimitResult {
  const res = consumeInMemoryToken(
    key,
    options?.maxTokens ?? DEFAULT_MAX_TOKENS,
    options?.windowMs ?? REFILL_INTERVAL_MS,
    options?.now ?? Date.now()
  );
  return res.allowed ? { allowed: true } : { ...res, scope: "key" };
}

export function normalizeAccountKey(raw: string | undefined | null): string {
  return (raw ?? "").trim().toLowerCase();
}

/**
 * Venue-safe dual-layer in-memory check (also used as fallback when MongoDB is unavailable).
 * Evaluates:
 * 1. Progressive cooldown for the specific account (if accountKey provided)
 * 2. Per-account rate bucket (strict brute-force cap)
 * 3. Per-IP high-ceiling bucket (allows 200-300 distinct venue users/min, caps floods)
 */
export function checkAuthRateLimit(input: {
  action: AuthRateLimitAction;
  ip: string;
  accountKey?: string | null;
  now?: number;
}): RateLimitResult {
  const now = input.now ?? Date.now();
  const acct = normalizeAccountKey(input.accountKey);
  const ip = (input.ip || "unknown").trim();

  if (acct) {
    const failKey = `fail:${input.action}:${acct}`;
    const rec = failureRecords.get(failKey);
    if (rec && rec.lockedUntil > now) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
        scope: "account",
      };
    }

    const acctLimit = AUTH_ACCOUNT_LIMITS[input.action];
    const acctRes = consumeInMemoryToken(`acct:${input.action}:${acct}`, acctLimit.maxRequests, acctLimit.windowMs, now);
    if (!acctRes.allowed) {
      return { ...acctRes, scope: "account" };
    }
  }

  const ipLimit = AUTH_IP_CEILINGS[input.action];
  const ipRes = consumeInMemoryToken(`ip:${input.action}:${ip}`, ipLimit.maxRequests, ipLimit.windowMs, now);
  if (!ipRes.allowed) {
    return { ...ipRes, scope: "ip" };
  }

  return { allowed: true };
}

export function recordAuthFailureInMemory(action: AuthRateLimitAction, accountKey: string, now = Date.now()): {
  consecutiveFailures: number;
  cooldownSeconds: number;
} {
  const acct = normalizeAccountKey(accountKey);
  if (!acct) return { consecutiveFailures: 0, cooldownSeconds: 0 };
  const failKey = `fail:${action}:${acct}`;
  const prev = failureRecords.get(failKey);
  const nextFailures = (prev?.consecutiveFailures ?? 0) + 1;
  const cooldownSeconds = cooldownSecondsForFailures(nextFailures);
  failureRecords.set(failKey, {
    consecutiveFailures: nextFailures,
    lockedUntil: cooldownSeconds > 0 ? now + cooldownSeconds * 1000 : 0,
  });
  return { consecutiveFailures: nextFailures, cooldownSeconds };
}

export function resetAuthFailuresInMemory(action: AuthRateLimitAction, accountKey: string) {
  const acct = normalizeAccountKey(accountKey);
  if (!acct) return;
  failureRecords.delete(`fail:${action}:${acct}`);
}

async function consumeMongoWindow(
  key: string,
  maxRequests: number,
  windowMs: number,
  now: Date
): Promise<RateLimitResult> {
  const { connectDB } = await import("@/server/db/connect");
  const { RateLimitBucket } = await import("@/server/models/RateLimitBucket");
  await connectDB();

  const existing = await RateLimitBucket.findOne({ key }).lean();
  if (existing?.lockedUntil && new Date(existing.lockedUntil).getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(existing.lockedUntil).getTime() - now.getTime()) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  const windowExpired = !existing || now.getTime() - new Date(existing.windowStart).getTime() >= windowMs;
  const expiresAt = new Date(now.getTime() + Math.max(windowMs * 2, 10 * 60_000));

  if (windowExpired) {
    try {
      await RateLimitBucket.findOneAndUpdate(
        { key },
        {
          $set: {
            count: 1,
            windowStart: now,
            expiresAt,
          },
          $setOnInsert: {
            consecutiveFailures: 0,
            lockedUntil: null,
          },
        },
        { upsert: true, returnDocument: "after" }
      );
      return { allowed: true };
    } catch (err) {
      // Concurrent first-request burst on a fresh venue IP can race on unique `key` upsert (E11000).
      // Fall through to the atomic $inc path instead of dropping out of distributed counting.
      const isDup = typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000;
      if (!isDup) throw err;
    }
  }

  const updated = await RateLimitBucket.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $set: { expiresAt } },
    { returnDocument: "after" }
  ).lean();

  if (updated && updated.count > maxRequests) {
    const windowEndsAt = new Date(updated.windowStart).getTime() + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((windowEndsAt - now.getTime()) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

/**
 * Multi-instance distributed rate limiter backed by MongoDB TTL buckets.
 * Falls back cleanly to in-memory dual-layer limiting if MongoDB is unavailable.
 */
export async function checkDistributedAuthRateLimit(input: {
  action: AuthRateLimitAction;
  ip: string;
  accountKey?: string | null;
}): Promise<RateLimitResult> {
  const now = new Date();
  const acct = normalizeAccountKey(input.accountKey);
  const ip = (input.ip || "unknown").trim();

  // In unit tests without a real DB connection, stay fast and deterministic in memory.
  if (process.env.NODE_ENV === "test") {
    return checkAuthRateLimit({ ...input, now: now.getTime() });
  }

  try {
    if (acct) {
      const acctLimit = AUTH_ACCOUNT_LIMITS[input.action];
      const acctRes = await consumeMongoWindow(
        `auth:acct:${input.action}:${acct}`,
        acctLimit.maxRequests,
        acctLimit.windowMs,
        now
      );
      if (!acctRes.allowed) return { ...acctRes, scope: "account" };
    }

    const ipLimit = AUTH_IP_CEILINGS[input.action];
    const ipRes = await consumeMongoWindow(
      `auth:ip:${input.action}:${ip}`,
      ipLimit.maxRequests,
      ipLimit.windowMs,
      now
    );
    if (!ipRes.allowed) return { ...ipRes, scope: "ip" };

    return { allowed: true };
  } catch {
    return checkAuthRateLimit({ ...input, now: now.getTime() });
  }
}

/** Records a failed auth attempt against an account for progressive cooldowns across instances. */
export async function recordAuthFailure(action: AuthRateLimitAction, accountKey: string): Promise<void> {
  const acct = normalizeAccountKey(accountKey);
  if (!acct) return;
  recordAuthFailureInMemory(action, acct);
  if (process.env.NODE_ENV === "test") return;

  try {
    const { connectDB } = await import("@/server/db/connect");
    const { RateLimitBucket } = await import("@/server/models/RateLimitBucket");
    await connectDB();
    const key = `auth:acct:${action}:${acct}`;
    const now = new Date();
    const existing = await RateLimitBucket.findOne({ key }).lean();
    const nextFailures = (existing?.consecutiveFailures ?? 0) + 1;
    const cooldownSec = cooldownSecondsForFailures(nextFailures);
    const lockedUntil = cooldownSec > 0 ? new Date(now.getTime() + cooldownSec * 1000) : null;
    const expiresAt = new Date(now.getTime() + Math.max((cooldownSec + 600) * 1000, 15 * 60_000));

    await RateLimitBucket.findOneAndUpdate(
      { key },
      {
        $set: { consecutiveFailures: nextFailures, lockedUntil, expiresAt },
        $setOnInsert: { count: 1, windowStart: now },
      },
      { upsert: true }
    );
  } catch {
    // In-memory state already recorded.
  }
}

/** Resets progressive failure lockouts after a successful login or verification. */
export async function resetAuthFailures(action: AuthRateLimitAction, accountKey: string): Promise<void> {
  const acct = normalizeAccountKey(accountKey);
  if (!acct) return;
  resetAuthFailuresInMemory(action, acct);
  if (process.env.NODE_ENV === "test") return;

  try {
    const { connectDB } = await import("@/server/db/connect");
    const { RateLimitBucket } = await import("@/server/models/RateLimitBucket");
    await connectDB();
    await RateLimitBucket.updateOne(
      { key: `auth:acct:${action}:${acct}` },
      { $set: { consecutiveFailures: 0, lockedUntil: null } }
    );
  } catch {
    // Non-fatal cleanup.
  }
}

// Prevents unbounded memory growth from one-off/abandoned keys (e.g. IPs that never return).
const MAX_BUCKETS = 10_000;
export function pruneRateLimitBuckets(now = Date.now()) {
  if (buckets.size > MAX_BUCKETS) {
    const cutoff = now - REFILL_INTERVAL_MS * 10;
    for (const [key, bucket] of buckets) {
      if (bucket.lastRefillAt < cutoff) buckets.delete(key);
    }
  }
  if (failureRecords.size > MAX_BUCKETS) {
    for (const [key, rec] of failureRecords) {
      if (rec.lockedUntil > 0 && rec.lockedUntil < now - 600_000) failureRecords.delete(key);
    }
  }
}

/** Test helper to isolate state between test cases. */
export function resetAllInMemoryRateLimits() {
  buckets.clear();
  failureRecords.clear();
}
