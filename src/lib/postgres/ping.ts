import "server-only";

import { logger } from "@/lib/observability/logger";
import { prisma } from "@/lib/postgres/prisma";
import { withTimeLimit } from "@/lib/time-limit";

// A suspended Neon compute takes a second or two to wake up.
const PING_TIMEOUT_MS = 5_000;

// Whether the database answers a query. Reads no table.
export async function isDatabaseUp(): Promise<boolean> {
  try {
    await withTimeLimit(prisma.$queryRaw`SELECT 1`, PING_TIMEOUT_MS);
    return true;
  } catch (error) {
    await logger.error("The database does not answer", { error });
    return false;
  }
}
