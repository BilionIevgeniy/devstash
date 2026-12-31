import {
  CANCELLATION_KINDS,
  contractStateFor,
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

/** A cancellation of § 312k BGB, or the withdrawal of § 356a BGB (ADR 0042). */
export const DECLARATION_KINDS = [...CANCELLATION_KINDS, "withdrawal"] as const;
export type DeclarationKind = (typeof DECLARATION_KINDS)[number];

// The column is a text. A kind this code does not know (a row of a newer
// deployment, after a rollback) must reach the operator and never be answered
// as another one, so it throws and the declaration is handed over.
export function declarationKind(value: string): DeclarationKind {
  const kind = DECLARATION_KINDS.find((known) => known === value);
  if (!kind) throw new Error("A declaration of an unknown kind");
  return kind;
}

/**
 * What a declaration did to the contract. "none": there was none to end.
 * "untouched": there is one, and a withdrawal from the open form changes nothing
 * in it before the operator has asked the holder (ADR 0043).
 */
export type DeclarationEffect = "cancelled" | "already" | "none" | "untouched";

/** The columns of a subscription row a cancellation decides on. */
export interface ContractSnapshot {
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  withdrawalWaiverAt: Date | null;
  termsVersion: string | null;
}

/**
 * "cancel": ask Stripe to end it. "cancelled": an earlier run of this
 * declaration did. "already": it was ending before. "none": nothing to end.
 */
export type ContractStep = "cancel" | "cancelled" | "already" | "none";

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

// Whether the declaration may change the contract by itself. Anyone can fill in
// the open form with somebody's address. A cancellation acts all the same: it is
// effective when it arrives and can be undone in the portal (ADR 0032).
export function mayEndContract(row: {
  kind: string;
  signedIn: boolean;
}): boolean {
  return row.kind !== "withdrawal" || row.signedIn;
}

/** The columns that say which emails a declaration still needs. */
interface MailState {
  kind: string;
  signedIn: boolean;
  userId: string | null;
  effect: string | null;
  confirmedAt: Date | null;
  receiptSkippedAt: Date | null;
}

// A cancellation from the open form is confirmed only when it ended a running
// contract (ADR 0032). The holder's own always is (§ 312k (4) BGB), and a
// withdrawal too, whatever it met (§ 356a (4) BGB). With no account there is
// no address we may write to.
export function needsConfirmation(row: MailState): boolean {
  if (row.confirmedAt || row.receiptSkippedAt || !row.userId) return false;
  return (
    row.effect === "cancelled" || row.signedIn || row.kind === "withdrawal"
  );
}

// The operator acts on a cancellation for good cause of a contract that was
// there, and on every withdrawal: one that met no contract (a mistyped address,
// a payment we do not know yet, a deleted account) may still ask for money back.
export function needsOperatorNotice(row: {
  kind: string;
  effect: string | null;
  operatorNotifiedAt: Date | null;
}): boolean {
  if (row.operatorNotifiedAt || row.kind === "ordinary") return false;
  return row.kind !== "extraordinary" || row.effect !== "none";
}

// A withdrawal from the open form that met no contract: a mistyped address, or
// anything a stranger made up. Each is kept for the operator, but one email a
// day tells of all of them, so that nobody can bury the real notices.
export function isForDigest(row: {
  kind: string;
  signedIn: boolean;
  effect: string | null;
}): boolean {
  return row.kind === "withdrawal" && !row.signedIn && row.effect === "none";
}

/** The email of a declaration that changed nothing, asked for by a stranger? */
export function isReceiptLimited(row: MailState): boolean {
  return !row.signedIn && row.effect !== "cancelled";
}

function sameWords(a: string, b: string): boolean {
  const normal = (text: string) => text.trim().toLowerCase();
  return normal(a) === normal(b);
}

// The name an email to the holder may repeat: their own. Anyone can fill in the
// open form, and DevStash does not carry a stranger's words (ADR 0032).
export function nameForHolder(
  row: { name: string; signedIn: boolean },
  accountName: string | null,
): string | null {
  const isOwn = accountName !== null && sameWords(row.name, accountName);
  return row.signedIn || isOwn ? row.name : null;
}
