import "server-only";

import { Redis } from "@upstash/redis";

let redis: Redis | undefined;

// The one Upstash client. Created on first use so a build never needs the
// credentials. Preview and Production share the database (README, "Secrets of
// the server"), so a key that must not mix them names its environment.
export function getRedis(): Redis {
  if (redis) return redis;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error(
      "UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set",
    );
  }
  redis = new Redis({ url, token });
  return redis;
}
