import "server-only";

import { logger } from "@/lib/observability/logger";
import { prisma } from "@/lib/postgres/prisma";
import { withTimeLimit } from "@/lib/time-limit";

// A suspended Neon compute takes a second or two to wake up.
const PING_TIMEOUT_MS = 5_000;

let pending: Promise<unknown> | undefined;

// The time limit ends our wait and not the query, which keeps its connection.
// So there is one at a time: with a new one for each check a silent database
// would cost the pool all of its ten connections, and the pages with it.
function ping(): Promise<unknown> {
  pending ??= prisma.$queryRaw`SELECT 1`.finally(() => {
    pending = undefined;
  });
  return pending;
}

// Whether the database answers a query. Reads no table.
export async function isDatabaseUp(): Promise<boolean> {
  try {
    await withTimeLimit(ping(), PING_TIMEOUT_MS);
    return true;
  } catch (error) {
    await logger.error("The database does not answer", { error });
    return false;
  }
}
