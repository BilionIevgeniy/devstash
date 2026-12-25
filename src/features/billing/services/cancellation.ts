import "server-only";

import type { CancellationRecord } from "@/features/billing/_internal/emails/cancellation-email";
import { getContractSnapshot } from "@/features/billing/_internal/queries";
import {
  confirmToHolder,
  endWithTerm,
  notifyOperator,
} from "@/features/billing/_internal/services/contract-end";
import { contractStateFor } from "@/features/billing/domain/cancellation";
import type { OwnCancellationInput } from "@/features/billing/schemas";
import { checkOwnDeclarationLimit } from "@/features/billing/services/cancellation-limits";
import type { Locale } from "@/i18n/config";
import { fail, ok, type OperationResult } from "@/lib/errors/action-result";

/** What a declaration did: only "cancelled" changed anything. */
type Effect =
  | { status: "none" }
  | { status: "already" | "cancelled"; periodEnd: Date | null };

// A contract that does not run, or already ends, is left alone: no Stripe call,
// and the caller sends no second email.
async function cancelAtPeriodEnd(userId: string): Promise<Effect> {
  const contract = await getContractSnapshot(userId);
  const { status } = contractStateFor(contract);
  if (!contract || status === "none") return { status: "none" };

  const periodEnd = contract.currentPeriodEnd;
  if (status === "cancelling") return { status: "already", periodEnd };

  const { stripeCustomerId, stripeSubscriptionId } = contract;
  if (!stripeCustomerId || !stripeSubscriptionId) return { status: "none" };
  return {
    status: "cancelled",
    periodEnd: await endWithTerm({
      userId,
      customerId: stripeCustomerId,
      subscriptionId: stripeSubscriptionId,
      periodEnd,
    }),
  };
}

function extraordinaryFacts(
  userId: string,
  record: CancellationRecord,
): Record<string, string> {
  return {
    declaredAt: record.declaredAt.toISOString(),
    userId,
    ...(record.name ? { name: record.name } : {}),
    reason: record.reason ?? "",
  };
}

// The notice is all that carries this declaration, so one that does not go out
// is a failure the holder sees and can repeat. Then the confirmation, as for
// every declaration of the holder (§ 312k (4) BGB).
async function declareEarlierEnd(
  userId: string,
  record: CancellationRecord,
): Promise<OperationResult<{ declaredAt: string }>> {
  const limit = await checkOwnDeclarationLimit(userId, record.declaredAt);
  if (!limit.success) return limit;
  const isNotified = await notifyOperator({
    subject: "Extraordinary cancellation of a contract already ending",
    facts: extraordinaryFacts(userId, record),
    userId,
  });
  if (!isNotified) return fail("emailSendFailed");
  await confirmToHolder(userId, record);
  return ok({ declaredAt: record.declaredAt.toISOString() });
}

// The signed-in cancellation (§ 312k BGB): it takes effect at once, and the
// confirmation goes to the account's address.
export async function cancelOwnSubscription(
  userId: string,
  input: OwnCancellationInput,
  locale: Locale,
  now: Date,
): Promise<OperationResult<{ declaredAt: string }>> {
  const effect = await cancelAtPeriodEnd(userId);
  if (effect.status === "none") return fail("noLiveContract");
  // Already ending: the first declaration was confirmed. One for good cause
  // asks for an earlier end, which the operator decides by hand.
  if (effect.status === "already") {
    if (input.kind !== "extraordinary") {
      return ok({ declaredAt: now.toISOString() });
    }
    return declareEarlierEnd(userId, {
      locale,
      ...input,
      declaredAt: now,
      periodEnd: effect.periodEnd,
    });
  }

  const record: CancellationRecord = {
    locale,
    ...input,
    declaredAt: now,
    periodEnd: effect.periodEnd,
  };
  await confirmToHolder(userId, record);
  if (input.kind === "extraordinary") {
    await notifyOperator({
      subject: "Extraordinary cancellation",
      facts: extraordinaryFacts(userId, record),
      userId,
    });
  }
  return ok({ declaredAt: now.toISOString() });
}
