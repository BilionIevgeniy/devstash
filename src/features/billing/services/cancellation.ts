import "server-only";

import { buildCancellationEmail } from "@/features/billing/_internal/emails/cancellation-email";
import { getContractSnapshot } from "@/features/billing/_internal/queries";
import {
  confirmToHolder,
  endWithTerm,
} from "@/features/billing/_internal/services/contract-end";
import { contractStateFor } from "@/features/billing/domain/cancellation";
import type { OwnCancellationInput } from "@/features/billing/schemas";
import { declareForOwnContract } from "@/features/billing/services/cancellation-declaration";
import type { Locale } from "@/i18n/config";
import { fail, ok, type OperationResult } from "@/lib/errors/action-result";

// The signed-in cancellation (§ 312k BGB). An ordinary one takes effect at
// once, and the confirmation goes to the account's address; a failure of Stripe
// is an error the holder sees, with nothing done. One for good cause needs the
// operator, so it is stored first (ADR 0042).
export async function cancelOwnSubscription(
  userId: string,
  input: OwnCancellationInput,
  locale: Locale,
  now: Date,
): Promise<OperationResult<{ declaredAt: string }>> {
  const contract = await getContractSnapshot(userId);
  const { status } = contractStateFor(contract);
  const { stripeCustomerId, stripeSubscriptionId } = contract ?? {};
  if (status === "none" || !stripeCustomerId || !stripeSubscriptionId) {
    return fail("noLiveContract");
  }
  if (input.kind === "extraordinary") {
    return declareForOwnContract(
      userId,
      { kind: "extraordinary", reason: input.reason },
      locale,
      now,
    );
  }
  // Already ending: no Stripe call, and the first declaration was confirmed.
  const declared = ok({ declaredAt: now.toISOString() });
  if (status === "cancelling") return declared;

  const periodEnd = await endWithTerm({
    userId,
    customerId: stripeCustomerId,
    subscriptionId: stripeSubscriptionId,
    periodEnd: contract?.currentPeriodEnd ?? null,
  });
  await confirmToHolder(userId, () =>
    buildCancellationEmail({
      locale,
      kind: "ordinary",
      declaredAt: now,
      periodEnd,
    }),
  );
  return declared;
}
