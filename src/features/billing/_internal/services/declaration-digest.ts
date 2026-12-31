import "server-only";

import { getDigestDeclarations } from "@/features/billing/_internal/queries";
import { notifyOperator } from "@/features/billing/_internal/services/contract-end";
import { deleteDigested } from "@/features/billing/_internal/services/declaration-store";

// One email a day with the withdrawals from the open form that met no contract
// (isForDigest), the oldest first; what does not fit goes the next day. The key
// is the first and the last row, so a cron delivered twice sends one email. A
// digest that does not go out stays for the next run, and the notice is logged
// as an error.
export async function sendDigest(): Promise<number> {
  const rows = await getDigestDeclarations();
  const first = rows.at(0);
  const last = rows.at(-1);
  if (!first || !last) return 0;

  const isSent = await notifyOperator({
    subject: "Withdrawals that met no contract",
    facts: Object.fromEntries(
      rows.map(({ id, declaredAt, name, email, userId }) => [
        id,
        [declaredAt.toISOString(), email, name, userId ?? "no account"].join(
          "\n",
        ),
      ]),
    ),
    idempotencyKey: `cancellation/digest/${first.id}-${last.id}`,
  });
  if (!isSent) return 0;
  await deleteDigested(rows.map(({ id }) => id));
  return rows.length;
}
