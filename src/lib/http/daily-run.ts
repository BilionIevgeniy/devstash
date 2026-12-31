import "server-only";

import { logger } from "@/lib/observability/logger";
import { withTimeLimit } from "@/lib/time-limit";
import { getRedis } from "@/lib/vendors/redis";

// When the daily cron run last came to its end. A run that never starts writes
// no log line and no event, so its absence is the only sign (ADR 0044).

const TIMEOUT_MS = 2_500;
const KEPT_SECONDS = 30 * 24 * 60 * 60;

// Preview and Production share one Upstash database: a run by hand on a
// preview must not vouch for production.
function key(): string {
  return `cron:daily:last:${process.env.VERCEL_ENV ?? "development"}`;
}

// Never rejects: the jobs are done, and a missing record is what the check of
// the live site reports.
export async function recordDailyRun(now: Date): Promise<void> {
  try {
    await withTimeLimit(
      getRedis().set(key(), now.toISOString(), { ex: KEPT_SECONDS }),
      TIMEOUT_MS,
    );
  } catch (error) {
    await logger.error("Recording the daily run failed", { error });
  }
}

/** An ISO time, or null: no run in 30 days, or Upstash does not answer. */
export async function getLastDailyRun(): Promise<string | null> {
  try {
    return await withTimeLimit(getRedis().get<string>(key()), TIMEOUT_MS);
  } catch (error) {
    await logger.error("Reading the daily run failed", { error });
    return null;
  }
}
