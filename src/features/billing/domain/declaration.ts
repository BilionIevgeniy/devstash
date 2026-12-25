import {
  contractStateFor,
  type CancellationKind,
} from "@/features/billing/domain/cancellation";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

// How long one worker has a declaration for itself. Longer than the
// `maxDuration` of the cancellation page and of the cron route (60 s), so a
// lease that ran out means that its worker is gone.
export const DECLARATION_LEASE_MS = 5 * MINUTE_MS;

// The run after the answer and one of the daily job; what they cannot finish
// goes to the operator, since the confirmation is due without delay (§ 312k (4)).
export const DECLARATION_MAX_ATTEMPTS = 2;

/** How long a declaration the operator finishes by hand is kept. */
export const HANDED_OVER_DAYS = 30;

export function leaseEnd(now: Date): Date {
  return new Date(now.getTime() + DECLARATION_LEASE_MS);
}

export function handedOverCutoff(now: Date): Date {
  return new Date(now.getTime() - HANDED_OVER_DAYS * DAY_MS);
}

/** What a declaration did to the contract. */
export type DeclarationEffect = "cancelled" | "already";

/** The columns of a subscription row a cancellation decides on. */
export interface ContractSnapshot {
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  withdrawalWaiverAt: Date | null;
}

/**
 * "cancel": ask Stripe to end it. "cancelled": an earlier run of this
 * declaration did. "already": it was ending before. "none": nothing to end.
 */
export type ContractStep = "cancel" | DeclarationEffect | "none";

// `markedId` is the subscription an earlier run was about to cancel. Then the
// row's status says nothing, only whether that subscription is set to end: an
// unpaid one is not Pro, yet Stripe still has it. One the row no longer names
// is over.
function resumedStep(
  markedId: string,
  contract: ContractSnapshot | null,
): ContractStep {
  const isSame = contract?.stripeSubscriptionId === markedId;
  return isSame && !contract.cancelAtPeriodEnd ? "cancel" : "cancelled";
}

// A contract ordered after the declaration is not the one it meant: the daily
// job can run a day later. The order is known by its consent (ADR 0032); a
// subscription without one is older than the order step.
function isOrderedAfter(contract: ContractSnapshot, declaredAt: Date) {
  const orderedAt = contract.withdrawalWaiverAt;
  return orderedAt !== null && orderedAt > declaredAt;
}

export function contractStep(
  declaration: { declaredAt: Date; subscriptionId: string | null },
  contract: ContractSnapshot | null,
): ContractStep {
  if (declaration.subscriptionId) {
    return resumedStep(declaration.subscriptionId, contract);
  }
  const { declaredAt } = declaration;
  if (!contract || isOrderedAfter(contract, declaredAt)) return "none";
  const { status } = contractStateFor(contract);
  if (status === "none") {
    // Over by now, but its term ran on after the declaration: it was made in
    // time, so a good cause still reaches the operator.
    const { currentPeriodEnd } = contract;
    const ranOn = currentPeriodEnd !== null && currentPeriodEnd > declaredAt;
    return ranOn ? "already" : "none";
  }
  return status === "cancelling" ? "already" : "cancel";
}

/** Only a declaration that ended a running contract is confirmed (ADR 0032). */
export function needsConfirmation(row: {
  effect: string | null;
  confirmedAt: Date | null;
}): boolean {
  return row.effect === "cancelled" && !row.confirmedAt;
}

/** For good cause the operator decides, also on a contract already ending. */
export function needsOperatorNotice(row: {
  kind: string;
  operatorNotifiedAt: Date | null;
}): boolean {
  const kind: CancellationKind = "extraordinary";
  return row.kind === kind && !row.operatorNotifiedAt;
}
