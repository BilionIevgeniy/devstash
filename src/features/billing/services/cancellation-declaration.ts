import "server-only";

import { getUserIdByEmail } from "@/features/auth/queries";
import type { CancellationRecord } from "@/features/billing/_internal/emails/cancellation-email";
import {
  getContractSnapshot,
  getDeclaration,
  getDueDeclarationIds,
  type DeclarationRow,
} from "@/features/billing/_internal/queries";
import {
  confirmToHolder,
  endWithTerm,
  notifyOperator,
  PAGE_REQUEST,
} from "@/features/billing/_internal/services/contract-end";
import {
  claimDeclaration,
  deleteDeclaration,
  insertDeclaration,
  LeaseLostError,
  purgeHandedOver,
  recordCancelled,
  recordStep,
} from "@/features/billing/_internal/services/declaration-store";
import {
  contractStep,
  DECLARATION_MAX_ATTEMPTS,
  needsConfirmation,
  needsOperatorNotice,
} from "@/features/billing/domain/declaration";
import type { CancellationDeclarationInput } from "@/features/billing/schemas";
import { checkCancellationLimit } from "@/features/billing/services/cancellation-limits";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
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

// Stores the declaration of a signed-out visitor (§ 312k BGB, ADR 0040). It
// looks up no account, so the answer takes the same time for every address. A
// refused request stores nothing; a failed insert throws, since a record on
// screen with nothing behind it would be a lost declaration.
export async function acceptCancellationDeclaration(
  input: CancellationDeclarationInput,
  ip: string | null,
  locale: Locale,
  now: Date,
): Promise<OperationResult<{ id: string }>> {
  const limit = await checkCancellationLimit(input.email, ip, now);
  if (!limit.success) return limit;
  return ok({ id: await insertDeclaration(input, locale, now) });
}

// Finds the contract and ends it; null when there is none to end. Before the
// call to Stripe the row is marked with the account and the subscription, and a
// later run goes by the mark, not by the address, which may name another
// account by then: so it still confirms what this declaration ended.
async function endContract(
  row: DeclarationRow,
  request: StripeRequestOptions,
): Promise<DeclarationRow | null> {
  const userId = row.userId ?? (await getUserIdByEmail(row.email));
  if (!userId) return null;
  const contract = await getContractSnapshot(userId);
  const step = contractStep(row, contract);
  if (step === "none") return null;
  if (step === "cancelled") return recordCancelled(row, row.periodEnd);

  const periodEnd = contract?.currentPeriodEnd ?? null;
  if (step === "already") {
    return recordStep(row, { userId, effect: "already", periodEnd });
  }
  const customerId = contract?.stripeCustomerId;
  const subscriptionId = contract?.stripeSubscriptionId;
  if (!customerId || !subscriptionId) return null;
  const marked = await recordStep(row, { userId, subscriptionId, periodEnd });
  return recordCancelled(
    marked,
    await endWithTerm(
      { userId, customerId, subscriptionId, periodEnd },
      request,
    ),
  );
}

// The email repeats none of the visitor's free text (name, reason): the form is
// open to anyone, and DevStash must not carry a stranger's words to the holder.
function holderRecord(row: DeclarationRow): CancellationRecord {
  return {
    locale: isLocale(row.locale) ? row.locale : DEFAULT_LOCALE,
    kind: row.kind === "extraordinary" ? "extraordinary" : "ordinary",
    declaredAt: row.declaredAt,
    periodEnd: row.periodEnd,
  };
}

function operatorFacts(row: DeclarationRow): Record<string, string> {
  return {
    declaredAt: row.declaredAt.toISOString(),
    kind: row.kind,
    name: row.name,
    email: row.email,
    reason: row.reason ?? "",
    ...(row.userId ? { userId: row.userId } : {}),
  };
}

// Both emails are tried, so a refused address of the holder does not keep the
// operator from hearing of a good cause. Each has a mark and a key of its own,
// and is built from the row alone: a repeat is the same email, which Resend
// drops within 24 hours. True when none is left to send.
async function sendEmails(
  declaration: DeclarationRow,
  userId: string,
): Promise<boolean> {
  let row = declaration;
  if (needsConfirmation(row)) {
    const key = `cancellation/${row.id}/confirmation`;
    if (await confirmToHolder(userId, holderRecord(row), key)) {
      row = await recordStep(row, { confirmedAt: new Date() });
    }
  }
  if (needsOperatorNotice(row)) {
    const isSent = await notifyOperator({
      subject:
        row.effect === "cancelled"
          ? "Extraordinary cancellation"
          : "Extraordinary cancellation of a contract already ending",
      facts: operatorFacts(row),
      userId,
      idempotencyKey: `cancellation/${row.id}/operator`,
    });
    if (isSent) row = await recordStep(row, { operatorNotifiedAt: new Date() });
  }
  return !needsConfirmation(row) && !needsOperatorNotice(row);
}

/** True when the declaration is finished and its row deleted. */
async function runSteps(
  row: DeclarationRow,
  request: StripeRequestOptions,
): Promise<boolean> {
  const ended = row.effect ? row : await endContract(row, request);
  // Nothing to end, so nobody to confirm to; the screen holds the record.
  if (ended?.userId && !(await sendEmails(ended, ended.userId))) return false;
  await deleteDeclaration(row);
  return true;
}

// The row is read again for the steps of the run that just failed. A notice
// that was not sent is tried again by the next daily run.
async function handOver(claimed: DeclarationRow): Promise<DeclarationOutcome> {
  const row = await getDeclaration(claimed.id);
  if (!row) throw new LeaseLostError();
  const isSent = await notifyOperator({
    subject: "A cancellation needs to be finished by hand",
    facts: {
      ...operatorFacts(row),
      endedInStripe: row.effect ?? "unknown, check the subscription",
      confirmedToHolder: row.confirmedAt?.toISOString() ?? "no",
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
  await recordStep(claimed, { handedOverAt: new Date() });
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

// Works on one stored declaration: after the answer (the action's after()) and
// in the daily job. Safe to call twice: only the worker that claims the row goes
// on, and it goes on from the steps the row records. A failed row keeps its
// lease, so a second delivery of the cron does not use up the next attempt.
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
// long ago, then finishes the declarations a lost instance or a failure left
// open.
export async function finishDeclarations({
  now,
  deadline,
}: CronContext): Promise<CronJobReport> {
  const counts = {
    purged: await purgeHandedOver(now),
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
  return { counts, stoppedEarly: counts.left > 0 };
}
