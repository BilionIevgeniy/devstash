import "server-only";

import {
  countDigestDeclarations,
  getDigestDeclarations,
  type DeclarationRow,
} from "@/features/billing/_internal/queries";
import { notifyOperator } from "@/features/billing/_internal/services/contract-end";
import { deleteDigested } from "@/features/billing/_internal/services/declaration-store";
import { refundDeadline } from "@/features/billing/domain/open-withdrawal";

// One declaration as JSON on one line: every field keeps its name and its
// quotes, so a stranger's text cannot look like another field.
function digestLine(row: DeclarationRow): string {
  return JSON.stringify({
    declaredAt: row.declaredAt,
    refundBy: refundDeadline(row.declaredAt),
    userId: row.userId,
    acknowledged: row.confirmedAt !== null,
    email: row.email,
    name: row.name,
  });
}

// One email a day with the withdrawals from the open form that met no contract
// (isForDigest), the oldest first; what does not fit goes the next day, and the
// email says how many wait. The key is the first and the last row, so a cron
// delivered twice sends one email. A digest that does not go out stays for the
// next run, and notifyOperator logs the error.
export async function sendDigest(): Promise<number> {
  const rows = await getDigestDeclarations();
  const first = rows.at(0);
  const last = rows.at(-1);
  if (!first || !last) return 0;

  const left = (await countDigestDeclarations()) - rows.length;
  const isSent = await notifyOperator({
    subject: `Withdrawals that met no contract: ${rows.length}`,
    facts: {
      waitingForTomorrow: String(left),
      ...Object.fromEntries(rows.map((row) => [row.id, digestLine(row)])),
    },
    idempotencyKey: `cancellation/digest/${first.id}-${last.id}`,
  });
  if (!isSent) return 0;
  await deleteDigested(rows.map(({ id }) => id));
  return rows.length;
}
