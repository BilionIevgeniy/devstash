import "server-only";

import { getUserProfile } from "@/features/auth/queries";
import { buildOperatorNotice } from "@/features/billing/_internal/emails/operator-notice";
import { getContractSnapshot } from "@/features/billing/_internal/queries";
import { syncSubscription } from "@/features/billing/_internal/services/subscription-sync";
import type { BuiltEmail } from "@/lib/html";
import { OPERATOR } from "@/lib/legal/operator";
import { logger } from "@/lib/observability/logger";
import { sendEmail } from "@/lib/vendors/email";
import { getStripe, type StripeRequestOptions } from "@/lib/vendors/stripe";

// The SDK waits 80 seconds a call, longer than the 60 the page's functions
// live: a stalled call must end in time for its caller to report it. With the
// sync's read and one retry each this is 20 seconds at most.
export const PAGE_REQUEST: StripeRequestOptions = {
  timeout: 5_000,
  maxNetworkRetries: 1,
};

/** The subscription to end, with the end of its term as the row had it. */
export interface EndingContract {
  userId: string;
  customerId: string;
  subscriptionId: string;
  periodEnd: Date | null;
}

// Sets the subscription to end with its term, lets the sync write it and
// returns the end. Ending at the term, not at once, is what an ordinary
// cancellation means and what a wrongly filed one can still undo in the portal
// (ADR 0032). Asking Stripe twice changes nothing.
export async function endWithTerm(
  contract: EndingContract,
  request: StripeRequestOptions = PAGE_REQUEST,
): Promise<Date | null> {
  await getStripe().subscriptions.update(
    contract.subscriptionId,
    { cancel_at_period_end: true },
    request,
  );
  return syncedPeriodEnd(contract, request);
}

// Stripe has accepted the cancellation, so a sync that fails must not turn it
// into an error: the webhook brings the row up to date, and the holder still
// gets the confirmation. The period end is then the row's from before, as it is
// when the row names another subscription by now.
async function syncedPeriodEnd(
  { userId, customerId, subscriptionId, periodEnd }: EndingContract,
  request: StripeRequestOptions,
): Promise<Date | null> {
  try {
    await syncSubscription(customerId, subscriptionId, { request });
    const after = await getContractSnapshot(userId);
    return after?.stripeSubscriptionId === subscriptionId
      ? after.currentPeriodEnd
      : periodEnd;
  } catch (error) {
    await logger.error("Syncing a cancelled subscription failed", {
      error,
      userId,
    });
    return periodEnd;
  }
}

/**
 * Writes to the address on file. False when the email did not go out; an account
 * that is gone needs none.
 */
export async function confirmToHolder(
  userId: string,
  build: (accountName: string | null) => BuiltEmail,
  idempotencyKey?: string,
): Promise<boolean> {
  const profile = await getUserProfile(userId);
  if (!profile) return true;
  const result = await sendEmail({
    to: profile.email,
    ...build(profile.name),
    idempotencyKey,
  });
  if (!result.success) {
    await logger.error("The cancellation confirmation was not sent", {
      userId,
    });
  }
  return result.success;
}

interface OperatorMail {
  subject: string;
  facts: Record<string, string>;
  userId?: string | null;
  idempotencyKey?: string;
}

// The operator's inbox is where a declaration is finished by hand, so a notice
// that does not go out is an error: Sentry gets the ids.
export async function notifyOperator({
  subject,
  facts,
  userId,
  idempotencyKey,
}: OperatorMail): Promise<boolean> {
  const result = await sendEmail({
    to: OPERATOR.email,
    ...buildOperatorNotice({ subject, facts }),
    idempotencyKey,
  });
  if (!result.success) {
    await logger.error("Notifying the operator failed", {
      userId: userId ?? undefined,
    });
  }
  return result.success;
}
