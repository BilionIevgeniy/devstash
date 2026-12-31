import "server-only";

import { logger } from "@/lib/observability/logger";
import { prisma } from "@/lib/postgres/prisma";
import { withTimeLimit } from "@/lib/time-limit";

// A suspended Neon compute takes a second or two to wake up.
const PING_TIMEOUT_MS = 5_000;

// After this long a query that never settled is given up: its connection may be
// dead while new ones work, and the check must not call the database down for
// good.
const PENDING_MAX_MS = 60_000;

let pending: { startedAt: number; query: Promise<unknown> } | undefined;

// The time limit ends our wait and not the query, which keeps its connection.
// So there is one at a time: with a new one for each check a silent database
// would cost the pool its ten connections in two minutes, and the pages theirs.
function ping(now: number): Promise<unknown> {
  if (pending && now - pending.startedAt < PENDING_MAX_MS) return pending.query;
  const own = { startedAt: now, query: prisma.$queryRaw`SELECT 1`.then() };
  own.query = own.query.finally(() => {
    if (pending === own) pending = undefined;
  });
  pending = own;
  return own.query;
}

// Whether the database answers a query. Reads no table.
export async function isDatabaseUp(): Promise<boolean> {
  try {
    await withTimeLimit(ping(Date.now()), PING_TIMEOUT_MS);
    return true;
  } catch (error) {
    await logger.error("The database does not answer", { error });
    return false;
  }
}
