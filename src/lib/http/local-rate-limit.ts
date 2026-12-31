import "server-only";

import { sha256Hex } from "@/lib/hash";
import type { RateLimitPolicy } from "@/lib/vendors/rate-limit";

interface Window {
  count: number;
  resetAt: number;
}

// The most keys one instance keeps: past it the oldest are dropped, so an
// attacker with many addresses cannot grow the memory without bound.
const MAX_KEYS = 10_000;

const windows = new Map<string, Window>();

// A fixed-window counter in the memory of this instance. Its callers: the
// § 312k form while Upstash is down (ADR 0032), still bounded, not unbounded;
// the Web Vitals route (api/vitals), whose beacons are not worth an Upstash
// call each; and the health route, which must answer without Upstash. Weaker
// than Upstash (one counter per instance, gone on a cold start) on purpose.
// Keys are hashed, so the memory holds no address.
export function consumeLocalRateLimit(
  policy: RateLimitPolicy,
  identifier: string,
  now: number,
): boolean {
  const key = sha256Hex(`${policy.name}:${identifier}`);
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    // A Map keeps the place of a key that is set again: without the delete a
    // renewed counter would still be the oldest and the first to be dropped.
    windows.delete(key);
    if (windows.size >= MAX_KEYS) {
      const oldest = windows.keys().next().value;
      if (oldest !== undefined) windows.delete(oldest);
    }
    windows.set(key, { count: 1, resetAt: now + policy.windowSeconds * 1000 });
    return true;
  }
  current.count += 1;
  return current.count <= policy.limit;
}
