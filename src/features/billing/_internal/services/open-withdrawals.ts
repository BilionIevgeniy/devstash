import "server-only";

import {
  getOpenWithdrawals,
  type OpenWithdrawal,
} from "@/features/billing/_internal/queries";
import { notifyOperator } from "@/features/billing/_internal/services/contract-end";
import {
  deleteOpenWithdrawals,
  markReminded,
} from "@/features/billing/_internal/services/declaration-store";
import {
  daysLeft,
  isMarkedClosed,
  isRefunded,
  isReminderDue,
  mayStillRenew,
  reminderCutoff,
  type RefundFact,
} from "@/features/billing/domain/open-withdrawal";
import { stripeIdOf } from "@/features/billing/domain/subscription";
import { logger } from "@/lib/observability/logger";
import {
  getStripe,
  isStripeNotFound,
  type StripeRequestOptions,
} from "@/lib/vendors/stripe";

const PAGE_SIZE = 100;

/** The metadata key by which the operator closes a case that needs no refund. */
export const CLOSED_KEY = "withdrawalClosed";

interface Run {
  now: Date;
  deadline: number;
  request: StripeRequestOptions;
}

// Every refund since the oldest open withdrawal, or null when Stripe did not
// answer or the time was up: then nothing is taken as missing or as made.
async function listRefunds(
  since: Date,
  { deadline, request }: Run,
): Promise<RefundFact[] | null> {
  const refunds: RefundFact[] = [];
  let startingAfter: string | undefined;
  try {
    for (;;) {
      if (Date.now() > deadline) return null;
      const page = await getStripe().refunds.list(
        {
          created: { gte: Math.floor(since.getTime() / 1000) },
          limit: PAGE_SIZE,
          ...(startingAfter ? { starting_after: startingAfter } : {}),
        },
        request,
      );
      for (const { customer, status, created } of page.data) {
        refunds.push({
          customerId: stripeIdOf(customer),
          status,
          createdAt: new Date(created * 1000),
        });
      }
      if (!page.has_more) return refunds;
      startingAfter = page.data.at(-1)?.id;
    }
  } catch (error) {
    await logger.error("Reading the refunds failed", { error });
    return null;
  }
}

// Whether the operator has closed the case in Stripe: a withdrawal that came too
// late, or one the holder never sent, ends in no refund. The mark names the
// declarations, so a later one is a case of its own.
async function isClosedByHand(
  { row }: OpenWithdrawal,
  { deadline, request }: Run,
): Promise<boolean> {
  if (!row.subscriptionId || Date.now() > deadline) return false;
  try {
    const subscription = await getStripe().subscriptions.retrieve(
      row.subscriptionId,
      undefined,
      request,
    );
    return isMarkedClosed(subscription.metadata[CLOSED_KEY], row.id);
  } catch (error) {
    if (!isStripeNotFound(error)) {
      logger.warn("Reading a withdrawn subscription failed", {
        error,
        declarationId: row.id,
      });
    }
    return false;
  }
}

/** One case as JSON on one line: no text of a stranger can look like a field. */
function reminderLine(
  { row, isEnded }: OpenWithdrawal,
  refunds: RefundFact[] | null,
  now: Date,
): string {
  return JSON.stringify({
    daysLeft: daysLeft(row.settleBy, now),
    refundBy: row.settleBy,
    subscriptionEnded: isEnded,
    refunded: refunds === null ? "unknown" : isRefunded(row, refunds),
    renewsAt: mayStillRenew(row) && !isEnded ? row.periodEnd : null,
    signedIn: row.signedIn,
    customerId: row.customerId,
    subscriptionId: row.subscriptionId,
    email: row.email,
  });
}

async function remind(
  due: OpenWithdrawal[],
  refunds: RefundFact[] | null,
  now: Date,
): Promise<boolean> {
  const late = due.filter(({ row }) => daysLeft(row.settleBy, now) < 0);
  for (const { row } of late) {
    await logger.error("A withdrawal was not settled in time", {
      declarationId: row.id,
    });
  }
  const isSent = await notifyOperator({
    subject: `Withdrawals to settle: ${due.length}`,
    facts: {
      toClose: `end the subscription and refund it, or, when nothing is owed, set the subscription's metadata ${CLOSED_KEY} to the id below (several with commas between)`,
      ...Object.fromEntries(
        due.map((open) => [open.row.id, reminderLine(open, refunds, now)]),
      ),
    },
    idempotencyKey: `cancellation/reminder/${now.toISOString().slice(0, 10)}-${due[0].row.id}`,
  });
  if (isSent) {
    await markReminded(
      due.map(({ row }) => row.id),
      now,
    );
  }
  return isSent;
}

export interface FollowUp {
  counts: { settled: number; closed: number; reminded: number };
  /** The time was up before every open withdrawal was looked at. */
  stoppedEarly: boolean;
}

// The daily look at the open withdrawals (ADR 0043). Settled is what has ended
// and was refunded; what is not is in one email, on its days. A withdrawal the
// operator closed, or one long overdue, is no longer asked about; the row goes
// with the others the operator got (purgeHandedOver).
export async function followUpWithdrawals(run: Run): Promise<FollowUp> {
  const counts = { settled: 0, closed: 0, reminded: 0 };
  const open = await getOpenWithdrawals(reminderCutoff(run.now));
  if (open.length === 0) return { counts, stoppedEarly: false };

  const oldest = Math.min(...open.map(({ row }) => row.declaredAt.getTime()));
  const refunds = await listRefunds(new Date(oldest), run);
  const isSettled = ({ row, isEnded }: OpenWithdrawal) =>
    isEnded && refunds !== null && isRefunded(row, refunds);
  const settled = open.filter(isSettled);
  await deleteOpenWithdrawals(settled.map(({ row }) => row.id));
  counts.settled = settled.length;

  const due: OpenWithdrawal[] = [];
  for (const item of open) {
    if (isSettled(item) || !isReminderDue(item.row, run.now)) continue;
    if (await isClosedByHand(item, run)) {
      await deleteOpenWithdrawals([item.row.id]);
      counts.closed += 1;
    } else {
      due.push(item);
    }
  }
  if (due.length > 0 && (await remind(due, refunds, run.now))) {
    counts.reminded = due.length;
  }
  return { counts, stoppedEarly: Date.now() > run.deadline };
}
