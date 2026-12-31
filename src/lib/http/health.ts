import "server-only";

import { getLastDailyRun } from "@/lib/http/daily-run";
import { isDatabaseUp } from "@/lib/postgres/ping";
import type { RateLimitPolicy } from "@/lib/vendors/rate-limit";

export interface Health {
  /** The git commit this deployment was built from; null outside Vercel. */
  version: string | null;
  database: "ok" | "down";
  /** When the daily run last came to its end (ISO), or null when unknown. */
  dailyRunAt: string | null;
}

export const HEALTH_BY_IP: RateLimitPolicy = {
  name: "health-ip",
  limit: 30,
  windowSeconds: 60,
};

// Below the 15 seconds between two rounds of scripts/post-deploy-smoke.ts, so
// each round sees a fresh answer.
const KEPT_MS = 10_000;

// The daily run changes once a day, and Upstash counts its commands: a free
// database has 500,000 a month, which the limiter of sign-in lives on too.
const DAILY_RUN_KEPT_MS = 10 * 60_000;

let dailyRun: { readAt: number; at: string } | undefined;

// A missing time is asked for again, so a later round of the check can find it.
async function readDailyRun(now: number): Promise<string | null> {
  if (dailyRun && now - dailyRun.readAt < DAILY_RUN_KEPT_MS) return dailyRun.at;
  const at = await getLastDailyRun();
  if (at) dailyRun = { readAt: now, at };
  return at;
}

let current: { startedAt: number; health: Promise<Health> } | undefined;

async function checkHealth(now: number): Promise<Health> {
  const [isUp, dailyRunAt] = await Promise.all([
    isDatabaseUp(),
    readDailyRun(now),
  ]);
  return {
    version: process.env.VERCEL_GIT_COMMIT_SHA || null,
    database: isUp ? "ok" : "down",
    dailyRunAt,
  };
}

// Anybody may ask, so an instance asks the database at most once in ten seconds
// and hands the same answer to everyone in between.
export function readHealth(now: number): Promise<Health> {
  if (!current || now - current.startedAt >= KEPT_MS) {
    current = { startedAt: now, health: checkHealth(now) };
  }
  return current.health;
}
