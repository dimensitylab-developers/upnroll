import mongoose from "mongoose";
import { getConfig } from "@/lib/config";

export type MongoPoolOptions = {
  maxPoolSize: number;
  minPoolSize: number;
  maxIdleTimeMS: number;
  waitQueueTimeoutMS: number;
};

function parseClampedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

/**
 * Computes bounded Mongoose connection-pool settings sized for serverless / multi-instance
 * deployments (e.g. Vercel + MongoDB Atlas M0/Flex/M10):
 * - Default production maxPoolSize = 5 per instance so 50 concurrent lambdas use <= 250 connections,
 *   leaving generous headroom on a 500-connection Atlas tier for migrations, admin tasks, and monitoring.
 * - minPoolSize = 0 so idle serverless instances release sockets back to Atlas.
 * - maxIdleTimeMS = 30_000 closes idle sockets promptly.
 * - waitQueueTimeoutMS = 10_000 fails fast instead of hanging requests indefinitely.
 */
export function getMongoPoolOptions(env: NodeJS.ProcessEnv = process.env): MongoPoolOptions {
  const isProd = env.NODE_ENV === "production";
  const maxPoolSize = parseClampedInt(env.MONGODB_MAX_POOL_SIZE, isProd ? 5 : 10, 1, 50);
  const minPoolSize = parseClampedInt(env.MONGODB_MIN_POOL_SIZE, 0, 0, maxPoolSize);
  const maxIdleTimeMS = parseClampedInt(env.MONGODB_MAX_IDLE_TIME_MS, 30_000, 5_000, 300_000);
  const waitQueueTimeoutMS = parseClampedInt(env.MONGODB_WAIT_QUEUE_TIMEOUT_MS, 10_000, 1_000, 60_000);

  return { maxPoolSize, minPoolSize, maxIdleTimeMS, waitQueueTimeoutMS };
}

/**
 * Cache Components (`"use cache"`) forbids awaiting a Promise that was created
 * outside the cache scope. Mongoose reuses one connect Promise, and React
 * `cache()` uses a module Map — both trip that check.
 *
 * Rules here:
 * 1. Only one caller runs mongoose.connect(); others wait via a NEW Promise.
 * 2. Even the owner wraps connect in a Promise created in this call stack.
 */
let connectClaimed = false;

function waitUntilConnected(timeoutMs = 20_000): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("MongoDB connection timed out while waiting for an in-flight connect."));
    }, timeoutMs);

    const onConnected = () => {
      cleanup();
      resolve(mongoose);
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      mongoose.connection.off("connected", onConnected);
      mongoose.connection.off("error", onError);
    };

    mongoose.connection.once("connected", onConnected);
    mongoose.connection.once("error", onError);

    if (mongoose.connection.readyState === 1) {
      cleanup();
      resolve(mongoose);
    }
  });
}

export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;

  if (connectClaimed || mongoose.connection.readyState === 2) {
    return waitUntilConnected();
  }

  connectClaimed = true;
  const { MONGODB_URI } = getConfig();
  const pool = getMongoPoolOptions();
  mongoose.set("bufferCommands", false);

  try {
    // Wrap so the awaited Promise is created in this call stack (Cache Components).
    await new Promise<void>((resolve, reject) => {
      mongoose
        .connect(MONGODB_URI, {
          family: 4,
          serverSelectionTimeoutMS: 20_000,
          connectTimeoutMS: 20_000,
          maxPoolSize: pool.maxPoolSize,
          minPoolSize: pool.minPoolSize,
          maxIdleTimeMS: pool.maxIdleTimeMS,
          waitQueueTimeoutMS: pool.waitQueueTimeoutMS,
        })
        .then(
          () => resolve(),
          async (err: unknown) => {
            if (mongoose.connection.readyState !== 0) {
              try {
                await mongoose.disconnect();
              } catch {
                /* ignore */
              }
            }
            reject(err);
          }
        );
    });
    return mongoose;
  } finally {
    connectClaimed = false;
  }
}
