import "server-only";

import { getUserProfile } from "@/features/auth/queries";
import {
  getDeclaration,
  getDueDeclarationIds,
  type DeclarationRow,
} from "@/features/billing/_internal/queries";
import {
  notifyOperator,
  PAGE_REQUEST,
} from "@/features/billing/_internal/services/contract-end";
import {
  endContract,
  handOverSubject,
  operatorFacts,
  sendEmails,
} from "@/features/billing/_internal/services/declaration-steps";
import { sendDigest } from "@/features/billing/_internal/services/declaration-digest";
import { followUpWithdrawals } from "@/features/billing/_internal/services/open-withdrawals";
import {
  claimDeclaration,
  deleteDeclaration,
  insertDeclaration,
  LeaseLostError,
  purgeHandedOver,
  recordStep,
  type NewDeclaration,
} from "@/features/billing/_internal/services/declaration-store";
import {
  DECLARATION_MAX_ATTEMPTS,
  isForDigest,
  type DeclarationKind,
} from "@/features/billing/domain/declaration";
import {
  isFollowed,
  refundDeadline,
} from "@/features/billing/domain/open-withdrawal";
import {
  checkDeclarationLimit,
  checkOwnDeclarationLimit,
} from "@/features/billing/services/cancellation-limits";
import type { Locale } from "@/i18n/config";
import { ok, type OperationResult } from "@/lib/errors/action-result";
import type { CronContext, CronJobReport } from "@/lib/http/cron";
import { logger } from "@/lib/observability/logger";
import type { StripeRequestOptions } from "@/lib/vendors/stripe";

// No retry, unlike PAGE_REQUEST: the cron's jobs share one minute.
const CRON_REQUEST = { timeout: 5_000, maxNetworkRetries: 0 };
// The cron starts no declaration in the last part of its time: one takes a few
// calls to Stripe and to the email vendor.
const CRON_ROW_MS = 5_000;

/** "skipped": another worker has the row, or it is finished. */
type DeclarationOutcome = "finished" | "failed" | "handedOver" | "skipped";

// Stores the declaration of a signed-out visitor (§§ 312k, 356a BGB, ADR 0040).
// It looks up no account, so the answer takes the same time for every address.
// A refused request stores nothing; a failed insert throws, since a record on
// screen with nothing behind it would be a lost declaration.
export async function acceptDeclaration(
  input: NewDeclaration,
  ip: string | null,
  locale: Locale,
  now: Date,
): Promise<OperationResult<{ id: string }>> {
  const limit = await checkDeclarationLimit(input, ip, now);
  if (!limit.success) return limit;
  return ok({ id: await insertDeclaration(input, locale, now) });
}

/** What a signed-in holder declares and the operator has to act on. */
export interface OwnDeclaration {
  kind: Exclude<DeclarationKind, "ordinary">;
  /** Else the name of the account. */
  name?: string;
  reason?: string;
}

// The same for the holder, signed in: stored first too, so a failure of Stripe
// or of an email is tried again and never costs them the declaration
// (ADR 0042). It is worked on before the answer, so the page that follows shows
// the contract as it is then.
export async function declareForOwnContract(
  userId: string,
  { kind, name, reason }: OwnDeclaration,
  locale: Locale,
  now: Date,
): Promise<OperationResult<{ declaredAt: string }>> {
  const limit = await checkOwnDeclarationLimit(kind, userId, now);
  if (!limit.success) return limit;

  const profile = await getUserProfile(userId);
  if (!profile) throw new Error("The account of a declaration is gone");
  const id = await insertDeclaration(
    { email: profile.email, name: name ?? profile.name ?? "", kind, reason },
    locale,
    now,
    userId,
  );
  await processCancellationDeclaration(id, new Date());
  return ok({ declaredAt: now.toISOString() });
}

// The operator has it: from here only the daily job looks at the row, and only
// when it is a withdrawal to follow (ADR 0043). `handedOverAt` keeps every worker
// away, also one of a deployment that does not know `settleBy`, which would
// delete the row after a rollback.
function giveToOperator(row: DeclarationRow): Promise<DeclarationRow> {
  return recordStep(row, {
    handedOverAt: new Date(),
    ...(isFollowed(row) ? { settleBy: refundDeadline(row.declaredAt) } : {}),
  });
}

/** True when nothing is left to do here: the row is deleted, or waits. */
async function runSteps(
  row: DeclarationRow,
  request: StripeRequestOptions,
): Promise<boolean> {
  const ended = row.effect ? row : await endContract(row, request);
  if (!(await sendEmails(ended))) return false;
  if (isForDigest(ended)) {
    await recordStep(ended, { forDigest: true });
  } else if (isFollowed(ended)) {
    await giveToOperator(ended);
  } else {
    await deleteDeclaration(row);
  }
  return true;
}

// The row is read again for the steps of the run that just failed. A notice
// that was not sent is tried again by the next daily run.
async function handOver(claimed: DeclarationRow): Promise<DeclarationOutcome> {
  const row = await getDeclaration(claimed.id);
  if (!row) throw new LeaseLostError();
  const isSent = await notifyOperator({
    subject: handOverSubject(row),
    facts: {
      ...(await operatorFacts(row)),
      endedInStripe: row.effect ?? "unknown, check the subscription",
      confirmedToHolder: row.confirmedAt?.toISOString() ?? "no",
      noticeSentBefore: row.operatorNotifiedAt?.toISOString() ?? "no",
    },
    idempotencyKey: `cancellation/${row.id}/hand-over`,
  });
  if (!isSent) {
    // Tried again every day with no end, so this is where it is seen.
    await logger.error("Handing over a cancellation declaration failed", {
      declarationId: row.id,
    });
    return "failed";
  }
  // With the lease this worker claimed: the row was read again since.
  await giveToOperator({ ...row, leaseUntil: claimed.leaseUntil });
  return "handedOver";
}

async function work(
  row: DeclarationRow,
  request: StripeRequestOptions,
): Promise<DeclarationOutcome> {
  // Past the limit only after a run that was killed, or a hand-over not sent.
  if (row.attempts <= DECLARATION_MAX_ATTEMPTS) {
    try {
      if (await runSteps(row, request)) return "finished";
      await logger.error("A cancellation declaration has an email left", {
        declarationId: row.id,
      });
    } catch (error) {
      if (error instanceof LeaseLostError) throw error;
      await logger.error("Processing a cancellation declaration failed", {
        error,
        declarationId: row.id,
      });
    }
  }
  return row.attempts >= DECLARATION_MAX_ATTEMPTS ? handOver(row) : "failed";
}

// Works on one stored declaration: after the answer (the action's after()),
// before it for a holder signed in, and in the daily job. Safe to call twice:
// only the worker that claims the row goes on, and it goes on from the steps the
// row records. A failed row keeps its lease, so a second delivery of the cron
// does not use up the next attempt.
export async function processCancellationDeclaration(
  id: string,
  now: Date,
  request: StripeRequestOptions = PAGE_REQUEST,
): Promise<DeclarationOutcome> {
  try {
    const row = await claimDeclaration(id, now);
    return row ? await work(row, request) : "skipped";
  } catch (error) {
    if (error instanceof LeaseLostError) {
      logger.warn("A cancellation declaration went to another worker", {
        declarationId: id,
      });
      return "skipped";
    }
    await logger.error("Working on a cancellation declaration failed", {
      error,
      declarationId: id,
    });
    return "failed";
  }
}

// The daily job (app/api/cron/daily, ADR 0040): deletes what the operator got
// long ago, sends the digest, finishes the declarations a lost instance or a
// failure left open, and last, with the time that is left, follows the open
// withdrawals (ADR 0043).
export async function finishDeclarations({
  now,
  deadline,
}: CronContext): Promise<CronJobReport> {
  const counts = {
    purged: await purgeHandedOver(now),
    digest: await sendDigest(),
    finished: 0,
    failed: 0,
    handedOver: 0,
    skipped: 0,
    left: 0,
  };
  const ids = await getDueDeclarationIds(now);
  for (const [index, id] of ids.entries()) {
    if (Date.now() + CRON_ROW_MS > deadline) {
      counts.left = ids.length - index;
      break;
    }
    const outcome = await processCancellationDeclaration(
      id,
      new Date(),
      CRON_REQUEST,
    );
    counts[outcome] += 1;
  }
  const followed = await followUpWithdrawals({
    now,
    deadline,
    request: CRON_REQUEST,
  });
  return {
    counts: { ...counts, ...followed.counts },
    stoppedEarly: counts.left > 0 || followed.stoppedEarly,
  };
}
