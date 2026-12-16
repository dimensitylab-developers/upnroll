import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const HARDENING_DB = "upnrol_hardening_test";
const LOCAL_TEST_HOST_RE = /(127\.0\.0\.1|localhost)/i;

function readEnvFile(name: string): string | undefined {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const rel of ["../../frontend/.env.local", "../../frontend/.env"]) {
    try {
      const text = readFileSync(path.resolve(here, rel), "utf8");
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq < 0 || trimmed.slice(0, eq).trim() !== name) continue;
        const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
        if (val) return val;
      }
    } catch {
      continue;
    }
  }
  return undefined;
}

function forceIsolatedTestDb(uri: string): string {
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/?]+)(\/[^?]*)?(\?.*)?$/);
  if (!match) throw new Error("Invalid MONGODB_URI");
  if (!LOCAL_TEST_HOST_RE.test(match[1]!) && process.env.ALLOW_ATLAS_INTEGRATION_TEST !== "true") {
    throw new Error("SAFETY ABORT: Refusing to run hardening tests against a remote MongoDB host without ALLOW_ATLAS_INTEGRATION_TEST=true.");
  }
  return `${match[1]}/${HARDENING_DB}${match[3] ?? ""}`;
}

const rawUri = process.env.MONGODB_URI || readEnvFile("MONGODB_URI");
const runLiveAtlas = Boolean(
  rawUri &&
    /^mongodb(\+srv)?:\/\//.test(rawUri) &&
    (LOCAL_TEST_HOST_RE.test(rawUri) || process.env.ALLOW_ATLAS_INTEGRATION_TEST === "true")
);

if (runLiveAtlas && rawUri) {
  process.env.MONGODB_URI = forceIsolatedTestDb(rawUri);
  process.env.SESSION_SECRET = "h".repeat(32);
  // Ensure distributed rate-limit Mongo path is exercised during D1/D2 tests.
}

const mockEmailSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/email/console", () => ({
  getEmailAdapter: () => ({ send: (...args: unknown[]) => mockEmailSend(...args) }),
}));

describe.skipIf(!runLiveAtlas)("Match-Day Hardening Suite (Real MongoDB Atlas Replica Set)", () => {
  const adminActor = { userId: "507f1f77bcf86cd799439011", role: "ADMIN" as const };
  let mongooseConn: typeof import("mongoose");

  beforeAll(async () => {
    const { connectDB } = await import("@/server/db/connect");
    mongooseConn = await connectDB();
    // Ensure clean isolated hardening DB before starting.
    const db = mongooseConn.connection.db!;
    if (db.databaseName !== HARDENING_DB) {
      throw new Error(`SAFETY ABORT: Expected ${HARDENING_DB}, got ${db.databaseName}`);
    }
    await db.dropDatabase();
    // Sync unique indexes so concurrent E11000 races are genuinely enforced by MongoDB.
    const { MatchScoreEvent } = await import("@/server/models/MatchScoreEvent");
    const { RateLimitBucket } = await import("@/server/models/RateLimitBucket");
    const { OutboxJob } = await import("@/server/models/OutboxJob");
    const { Bracket } = await import("@/server/models/Bracket");
    const { Registration } = await import("@/server/models/Registration");
    await Promise.all([
      MatchScoreEvent.syncIndexes(),
      RateLimitBucket.syncIndexes(),
      OutboxJob.syncIndexes(),
      Bracket.syncIndexes(),
      Registration.syncIndexes(),
    ]);
  }, 120_000);

  afterAll(async () => {
    if (mongooseConn?.connection?.db?.databaseName === HARDENING_DB) {
      await mongooseConn.connection.db.dropDatabase();
    }
  }, 60_000);

  async function seedEventAndBracket(opts: {
    slug: string;
    athleteCount: number;
    capacity?: number;
    format?: "SINGLE_ELIMINATION" | "ROUND_ROBIN";
    eventNumber?: 1 | 2 | 3;
  }) {
    const { Event } = await import("@/server/models/Event");
    const { Division } = await import("@/server/models/Division");
    const { User } = await import("@/server/models/User");
    const { FighterProfile } = await import("@/server/models/FighterProfile");
    const { Registration } = await import("@/server/models/Registration");
    const { noGiTournamentScoringRules } = await import("./divisionTaxonomy");
    const { generateBracket, publishBracket } = await import("./bracketService");

    const event = await Event.create({
      name: `Hardening ${opts.slug}`,
      slug: opts.slug,
      venue: "Trial Arena",
      startDate: new Date(Date.now() + 86400_000),
      registrationOpensAt: new Date(Date.now() - 86400_000),
      registrationClosesAt: new Date(Date.now() + 43200_000),
      status: "REGISTRATION_OPEN",
      eventNumber: opts.eventNumber ?? 1,
      matCount: 3,
      scoringRules: noGiTournamentScoringRules(),
      paymentInstructions: { feeMinorUnits: 150_000, currency: "INR" },
    });

    const division = await Division.create({
      eventId: event._id,
      name: `Men 65-75 kg · Beginner (${opts.slug})`,
      discipline: "No-Gi",
      gender: "MALE",
      weightBand: "65-75",
      experienceLevel: "BEGINNER",
      capacity: opts.capacity ?? Math.max(opts.athleteCount, 16),
      filledCount: opts.athleteCount,
      tournamentFormat: opts.format ?? "SINGLE_ELIMINATION",
    });

    const regIds: string[] = [];
    const userIds: string[] = [];
    for (let i = 0; i < opts.athleteCount; i++) {
      const u = await User.create({
        email: `stress-${opts.slug}-${i}@trial.test`,
        passwordHash: "hash",
        role: "GRAPPLER",
        displayName: `Athlete ${i + 1}`,
        emailVerified: true,
      });
      userIds.push(String(u._id));
      await FighterProfile.create({
        userId: u._id,
        slug: `stress-${opts.slug}-${i}`,
        displayName: `Athlete ${i + 1}`,
        gender: "Male",
        beltRank: "White",
        weightDivision: "65-75",
        academy: `Gym ${(i % 3) + 1}`,
        gym: `Gym ${(i % 3) + 1}`,
        age: 22 + (i % 8),
        yearsTraining: 1 + (i % 3),
        careerWins: i,
        medicallyFit: true,
      });
      const r = await Registration.create({
        userId: u._id,
        eventId: event._id,
        divisionId: division._id,
        status: "CONFIRMED",
        feeSnapshotMinorUnits: 150_000,
      });
      regIds.push(String(r._id));
    }

    const bracket = await generateBracket(adminActor, String(division._id), regIds, { type: "fair" }, {
      format: opts.format ?? "SINGLE_ELIMINATION",
    });
    await publishBracket(adminActor, String(bracket._id));
    return { event, division, bracket, regIds, userIds };
  }

  it("[A1,A2,A3,A4,A5,A7] concurrent judge double-taps, version conflicts, undo & 5x finalize storm", async () => {
    const { Match } = await import("@/server/models/Match");
    const { MatchScoreEvent } = await import("@/server/models/MatchScoreEvent");
    const { OutboxJob } = await import("@/server/models/OutboxJob");
    const { applyScoreEvent, undoScoreEvent, finalizeMatchResult } = await import("./scoringService");

    const { bracket } = await seedEventAndBracket({ slug: "sec-a", athleteCount: 4 });
    const round0 = await Match.find({ bracketId: bracket._id, round: 0 }).sort({ order: 1 }).lean();
    const matchId = String(round0[0]!._id);
    const compA = String(round0[0]!.competitorARegistrationId);

    // A1: 8 concurrent identical idempotencyKey taps -> exact +2 points, 1 MatchScoreEvent
    const a1Results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        applyScoreEvent(
          { kind: "ADMIN", actor: adminActor },
          { matchId, type: "POINT", side: "A", code: "TAKEDOWN", idempotencyKey: "dup-tap-1", expectedVersion: 0 }
        )
      )
    );
    const a1Fulfilled = a1Results.filter((r) => r.status === "fulfilled");
    expect(a1Fulfilled.length).toBeGreaterThanOrEqual(1);
    const afterA1 = await Match.findById(matchId).lean();
    expect(afterA1!.scoreA).toBe(2);
    expect(afterA1!.scoreVersion).toBe(1);
    const evCountA1 = await MatchScoreEvent.countDocuments({ matchId });
    expect(evCountA1).toBe(1);

    // A2: 6 concurrent DIFFERENT idempotencyKeys at same expectedVersion=1 -> exact 1 succeeds
    const a2Results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, idx) =>
        applyScoreEvent(
          { kind: "ADMIN", actor: adminActor },
          { matchId, type: "POINT", side: "B", code: "TAKEDOWN", idempotencyKey: `race-tap-${idx}`, expectedVersion: 1 }
        )
      )
    );
    const a2Successes = a2Results.filter((r) => r.status === "fulfilled");
    expect(a2Successes.length).toBe(1);
    const afterA2 = await Match.findById(matchId).lean();
    expect(afterA2!.scoreA).toBe(2);
    expect(afterA2!.scoreB).toBe(2);
    expect(afterA2!.scoreVersion).toBe(2);

    // A7: Finalize on POINTS when tied 2-2 must be rejected cleanly
    await expect(
      finalizeMatchResult(
        { kind: "ADMIN", actor: adminActor },
        { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-tied", expectedVersion: 2 }
      )
    ).rejects.toThrow(/tied|draw|Cannot finalize/i);

    // A3: Concurrent Undo double-tap with same idempotencyKey on B's takedown
    const bEvent = await MatchScoreEvent.findOne({ matchId, side: "B" }).lean();
    const a3Results = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        undoScoreEvent(
          { kind: "ADMIN", actor: adminActor },
          { matchId, eventId: String(bEvent!._id), idempotencyKey: "undo-dup-1", expectedVersion: 2 }
        )
      )
    );
    expect(a3Results.filter((r) => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);
    const afterA3 = await Match.findById(matchId).lean();
    expect(afterA3!.scoreB).toBe(0);
    expect(afterA3!.scoreA).toBe(2);
    expect(String(afterA3!.provisionalWinnerRegistrationId)).toBe(compA);

    // A4: 5x concurrent Finalize storm (same + different keys) -> finalized ONCE, 1 recalc job, 1 notify job
    const vBeforeFinal = afterA3!.scoreVersion;
    const a4Results = await Promise.allSettled([
      finalizeMatchResult({ kind: "ADMIN", actor: adminActor }, { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-storm-1", expectedVersion: vBeforeFinal }),
      finalizeMatchResult({ kind: "ADMIN", actor: adminActor }, { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-storm-1", expectedVersion: vBeforeFinal }),
      finalizeMatchResult({ kind: "ADMIN", actor: adminActor }, { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-storm-2", expectedVersion: vBeforeFinal }),
      finalizeMatchResult({ kind: "ADMIN", actor: adminActor }, { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-storm-3", expectedVersion: vBeforeFinal }),
      finalizeMatchResult({ kind: "ADMIN", actor: adminActor }, { matchId, outcomeCode: "POINTS", idempotencyKey: "fin-storm-4", expectedVersion: vBeforeFinal }),
    ]);
    expect(a4Results.filter((r) => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);

    const finalized = await Match.findById(matchId).lean();
    expect(finalized!.status).toBe("COMPLETED");
    expect(String(finalized!.winnerRegistrationId)).toBe(compA);
    const finalMatch = await Match.findOne({ bracketId: bracket._id, round: 1, order: 0 }).lean();
    expect(String(finalMatch!.competitorARegistrationId)).toBe(compA);
    const recalcJobs = await OutboxJob.countDocuments({ type: "RANKINGS_RECALC", "payload.matchId": matchId });
    expect(recalcJobs).toBe(1);

    // A5: Score tap AFTER finalization must be rejected
    await expect(
      applyScoreEvent(
        { kind: "ADMIN", actor: adminActor },
        { matchId, type: "POINT", side: "A", code: "MOUNT", idempotencyKey: "post-final-tap", expectedVersion: finalized!.scoreVersion }
      )
    ).rejects.toThrow(/not open for scoring/i);
  }, 45_000);

  it("[B4,B5] guarded bracket unpublish allowed pre-match, strictly blocked once LIVE/scored", async () => {
    const { Match } = await import("@/server/models/Match");
    const { Bracket } = await import("@/server/models/Bracket");
    const { publishBracket, unpublishBracket } = await import("./bracketService");
    const { applyScoreEvent } = await import("./scoringService");

    const { bracket } = await seedEventAndBracket({ slug: "sec-b", athleteCount: 5 });

    // B4a: Unpublish allowed when zero matches have started/scored
    const drafted = await unpublishBracket(adminActor, String(bracket._id), "Weigh-in adjustment");
    expect(drafted.status).toBe("DRAFT");

    // B5: Concurrent republish race -> exact 1 succeeds
    const pubRace = await Promise.allSettled([
      publishBracket(adminActor, String(bracket._id)),
      publishBracket(adminActor, String(bracket._id)),
    ]);
    expect(pubRace.filter((r) => r.status === "fulfilled").length).toBe(1);
    expect((await Bracket.findById(bracket._id).lean())!.status).toBe("PUBLISHED");

    // Start one match via score tap -> unpublish MUST now be strictly rejected
    const activeMatch = await Match.findOne({ bracketId: bracket._id, status: "SCHEDULED" }).lean();
    await applyScoreEvent(
      { kind: "ADMIN", actor: adminActor },
      { matchId: String(activeMatch!._id), type: "POINT", side: "A", code: "SWEEP", idempotencyKey: "start-b4", expectedVersion: 0 }
    );
    await expect(
      unpublishBracket(adminActor, String(bracket._id), "Trying after match started")
    ).rejects.toThrow(/Cannot unpublish/i);
  }, 45_000);

  it("[D1,D2] 60 concurrent distinct venue logins on 1 shared IP pass with 0 E11000 errors; brute force locks only attacker", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      const { checkDistributedAuthRateLimit, recordAuthFailure } = await import("@/server/http/rateLimit");
      const venueIp = "203.0.113.77";

      // D1: 60 distinct athletes hit the exact same venue IP simultaneously
      const burst = await Promise.all(
        Array.from({ length: 60 }, (_, i) =>
          checkDistributedAuthRateLimit({
            action: "login",
            ip: venueIp,
            accountKey: `venue-athlete-${i}@trial.test`,
          })
        )
      );
      expect(burst.every((r) => r.allowed)).toBe(true);

      // D2: Brute-force 6 wrong passwords on attacker account -> progressive lockout triggers
      for (let i = 0; i < 6; i++) {
        await recordAuthFailure("login", "victim@trial.test");
      }
      const victimCheck = await checkDistributedAuthRateLimit({
        action: "login",
        ip: venueIp,
        accountKey: "victim@trial.test",
      });
      expect(victimCheck.allowed).toBe(false);
      expect(victimCheck.scope).toBe("account");

      // Innocent athlete on the SAME venue IP is still allowed
      const innocentCheck = await checkDistributedAuthRateLimit({
        action: "login",
        ip: venueIp,
        accountKey: "innocent@trial.test",
      });
      expect(innocentCheck.allowed).toBe(true);
    } finally {
      (process.env as Record<string, string>).NODE_ENV = prevNodeEnv ?? "test";
    }
  }, 45_000);

  it("[E1,E2,H1] SMTP outage queues EMAIL_DISPATCH retries without crashing signup/schedule/reminders; poisoned job does not block healthy jobs", async () => {
    const { OutboxJob } = await import("@/server/models/OutboxJob");
    const { Match } = await import("@/server/models/Match");
    const { sendVerificationCode } = await import("./verificationMail");
    const { updateMatchSchedule } = await import("./matchService");
    const { enqueueOutboxJob, processDueOutboxJobs } = await import("./outboxService");

    // Simulate total SMTP outage
    mockEmailSend.mockRejectedValue(new Error("SMTP ECONNREFUSED 550"));

    // E1: Verification mail does not throw
    const verifyRes = await sendVerificationCode("507f1f77bcf86cd799439022", "smtp-down@trial.test");
    expect(verifyRes).toEqual({ delivered: false, queued: true });

    // E2: Live match scheduling does not crash when SMTP is down
    const { bracket } = await seedEventAndBracket({ slug: "sec-e", athleteCount: 4 });
    const m = await Match.findOne({ bracketId: bracket._id, round: 0 }).lean();
    await expect(
      updateMatchSchedule(adminActor, String(m!._id), { mat: "2", scheduledAt: new Date(Date.now() + 3600_000) })
    ).resolves.toBeDefined();

    // H1: Poisoned job fails cleanly without blocking healthy jobs behind it
    await enqueueOutboxJob({
      type: "EMAIL_DISPATCH",
      idempotencyKey: "poison-missing-fields",
      runAt: new Date(Date.now() - 5000),
      payload: {}, // intentionally invalid
      maxAttempts: 1,
    });
    mockEmailSend.mockResolvedValue(undefined);
    await enqueueOutboxJob({
      type: "EMAIL_DISPATCH",
      idempotencyKey: "healthy-email-after-poison",
      runAt: new Date(Date.now() - 4000),
      payload: { to: "healthy@trial.test", subject: "Test", body: "Hello" },
    });

    const processed = await processDueOutboxJobs(10);
    const poison = await OutboxJob.findOne({ idempotencyKey: "poison-missing-fields" }).lean();
    const healthy = await OutboxJob.findOne({ idempotencyKey: "healthy-email-after-poison" }).lean();
    expect(processed.length).toBeGreaterThanOrEqual(2);
    expect(poison!.status).toBe("FAILED");
    expect(healthy!.status).toBe("DONE");
  }, 45_000);

  it("[F1,G2] 10-way last-seat registration race + concurrent overlapping Atlas rankings recalculation", async () => {
    const { Event } = await import("@/server/models/Event");
    const { Division } = await import("@/server/models/Division");
    const { User } = await import("@/server/models/User");
    const { FighterProfile } = await import("@/server/models/FighterProfile");
    const { createRegistration } = await import("./registrationService");
    const { recalculateRankings } = await import("./rankingService");

    // F1: Capacity = 1, 10 fighters race simultaneously -> exact 1 seat granted
    const ev = await Event.create({
      name: "Race Event",
      slug: "sec-f-race",
      venue: "Arena",
      startDate: new Date(Date.now() + 86400_000),
      registrationOpensAt: new Date(Date.now() - 86400_000),
      registrationClosesAt: new Date(Date.now() + 86400_000),
      status: "REGISTRATION_OPEN",
      paymentInstructions: { feeMinorUnits: 100_000, currency: "INR" },
    });
    const div = await Division.create({
      eventId: ev._id,
      name: "Men 65-75 kg · Beginner",
      discipline: "No-Gi",
      gender: "MALE",
      weightBand: "65-75",
      experienceLevel: "BEGINNER",
      capacity: 1,
      filledCount: 0,
    });

    const racerIds: string[] = [];
    for (let i = 0; i < 10; i++) {
      const u = await User.create({
        email: `racer-${i}@trial.test`,
        passwordHash: "hash",
        role: "GRAPPLER",
        displayName: `Racer ${i}`,
        emailVerified: true,
      });
      await FighterProfile.create({
        userId: u._id,
        slug: `racer-${i}`,
        displayName: `Racer ${i}`,
        gender: "Male",
        beltRank: "White",
        weightDivision: "65-75",
        medicallyFit: true,
      });
      racerIds.push(String(u._id));
    }

    const raceRes = await Promise.allSettled(
      racerIds.map((uid) =>
        createRegistration({ userId: uid, role: "GRAPPLER" }, String(div._id), {
          consent: true,
          agreement: true,
        })
      )
    );
    expect(raceRes.filter((r) => r.status === "fulfilled").length).toBe(1);
    const updatedDiv = await Division.findById(div._id).lean();
    expect(updatedDiv!.filledCount).toBe(1);

    // G2: 2 concurrent overlapping recalculateRankings calls on Atlas replica set -> 0 crashes
    const recalcRace = await Promise.all([
      recalculateRankings(adminActor),
      recalculateRankings(adminActor),
    ]);
    expect(recalcRace[0].calculationVersion).toBeGreaterThanOrEqual(1);
    expect(recalcRace[1].calculationVersion).toBeGreaterThanOrEqual(1);
  }, 60_000);
});
