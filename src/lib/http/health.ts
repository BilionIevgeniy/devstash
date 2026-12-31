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

let current: { startedAt: number; health: Promise<Health> } | undefined;

async function checkHealth(): Promise<Health> {
  const [isUp, dailyRunAt] = await Promise.all([
    isDatabaseUp(),
    getLastDailyRun(),
  ]);
  return {
    version: process.env.VERCEL_GIT_COMMIT_SHA || null,
    database: isUp ? "ok" : "down",
    dailyRunAt,
  };
}

// Anybody may ask, so an instance asks the database and Upstash at most once in
// ten seconds and hands the same answer to everyone in between. Upstash is what
// sign-in needs (its limiter fails closed), and a query keeps Neon awake.
export function readHealth(now: number): Promise<Health> {
  if (!current || now - current.startedAt >= KEPT_MS) {
    current = { startedAt: now, health: checkHealth() };
  }
  return current.health;
}
