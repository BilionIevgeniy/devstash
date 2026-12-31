import "server-only";

import { getUserIdByEmail } from "@/features/auth/queries";
import { buildCancellationEmail } from "@/features/billing/_internal/emails/cancellation-email";
import { buildWithdrawalEmail } from "@/features/billing/_internal/emails/withdrawal-email";
import {
  getContractSnapshot,
  type DeclarationRow,
} from "@/features/billing/_internal/queries";
import {
  confirmToHolder,
  endWithTerm,
  notifyOperator,
} from "@/features/billing/_internal/services/contract-end";
import {
  recordCancelled,
  recordStep,
} from "@/features/billing/_internal/services/declaration-store";
import {
  contractStep,
  declarationKind,
  isForDigest,
  isReceiptLimited,
  mayEndContract,
  nameForHolder,
  needsConfirmation,
  needsOperatorNotice,
  type DeclarationKind,
} from "@/features/billing/domain/declaration";
import {
  mayStillRenew,
  refundDeadline,
} from "@/features/billing/domain/open-withdrawal";
import { isReceiptAllowed } from "@/features/billing/services/cancellation-limits";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import type { BuiltEmail } from "@/lib/html";
import type { StripeRequestOptions } from "@/lib/vendors/stripe";

// Finds the contract and ends it with its term. Before the call to Stripe the
// row is marked with the account and the subscription, and a later run goes by
// the mark, not by the address, which may name another account by then: so it
// still confirms what this declaration ended.
export async function endContract(
  row: DeclarationRow,
  request: StripeRequestOptions,
): Promise<DeclarationRow> {
  const userId = row.userId ?? (await getUserIdByEmail(row.email));
  if (!userId) return recordStep(row, { effect: "none" });
  const contract = await getContractSnapshot(userId);
  const step = contractStep(row, contract);
  if (step === "none") return recordStep(row, { userId, effect: "none" });
  if (step === "cancelled") return recordCancelled(row, row.periodEnd);

  // The ids are kept with the row: the contract goes with the account, and an
  // open withdrawal is followed by them (ADR 0043).
  const customerId = contract?.stripeCustomerId ?? null;
  const subscriptionId = contract?.stripeSubscriptionId ?? null;
  const periodEnd = contract?.currentPeriodEnd ?? null;
  const named = { userId, customerId, subscriptionId, periodEnd };
  if (step === "already") {
    return recordStep(row, { ...named, effect: "already" });
  }
  if (!customerId || !subscriptionId) {
    return recordStep(row, { userId, effect: "none" });
  }
  if (!mayEndContract(row)) {
    return recordStep(row, { ...named, effect: "untouched" });
  }
  const marked = await recordStep(row, named);
  return recordCancelled(
    marked,
    await endWithTerm(
      { userId, customerId, subscriptionId, periodEnd },
      request,
    ),
  );
}

function renewalAfter(effect: string | null): "stopped" | "unchanged" | "none" {
  if (effect === "none") return "none";
  return effect === "untouched" ? "unchanged" : "stopped";
}

// The email to the holder. From the open form it repeats none of the visitor's
// free text: DevStash must not carry a stranger's words to the holder.
function holderEmail(
  row: DeclarationRow,
  accountName: string | null,
): BuiltEmail {
  const locale = isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;
  const kind = declarationKind(row.kind);
  const name = nameForHolder(row, accountName);
  const { declaredAt, periodEnd } = row;
  if (kind === "withdrawal") {
    const renewal = renewalAfter(row.effect);
    return buildWithdrawalEmail({ locale, name, declaredAt, renewal });
  }
  return buildCancellationEmail({
    locale,
    kind,
    declaredAt,
    periodEnd,
    ...(row.signedIn && row.name ? { name: row.name } : {}),
    ...(row.signedIn && row.reason ? { reason: row.reason } : {}),
  });
}

const HAND_OVER_SUBJECTS: Record<DeclarationKind, string> = {
  ordinary: "A cancellation needs to be finished by hand",
  extraordinary: "A cancellation needs to be finished by hand",
  withdrawal: "A withdrawal needs to be finished by hand",
};

function noticeSubject(row: DeclarationRow): string {
  if (declarationKind(row.kind) === "withdrawal") {
    return "Withdrawal from a contract: check, end it and refund";
  }
  return row.effect === "cancelled"
    ? "Extraordinary cancellation"
    : "Extraordinary cancellation of a contract already ending";
}

/** An unknown kind gets a subject too: the hand-over is its only way out. */
export function handOverSubject(row: DeclarationRow): string {
  const subjects: Record<string, string | undefined> = HAND_OVER_SUBJECTS;
  return subjects[row.kind] ?? "A declaration needs to be finished by hand";
}

// What the operator needs to act (the runbook is in ADR 0042). The contract is
// read again: a deleted account has none left, and the notice then says less.
export async function operatorFacts(
  row: DeclarationRow,
): Promise<Record<string, string>> {
  const contract = row.userId ? await getContractSnapshot(row.userId) : null;
  const facts: Record<string, string | null | undefined> = {
    declaration: row.id,
    declaredAt: row.declaredAt.toISOString(),
    kind: row.kind,
    sentBy: row.signedIn
      ? "the account's holder, signed in"
      : "the open form, not verified: ask the holder before ending anything",
    name: row.name,
    email: row.email,
    reason: row.reason,
    contract: row.effect,
    renewsAt: mayStillRenew(row) ? row.periodEnd?.toISOString() : null,
    acknowledged: row.receiptSkippedAt
      ? "no, too many for this address today: do it by hand"
      : null,
    refundBy:
      row.kind === "withdrawal"
        ? refundDeadline(row.declaredAt).toISOString()
        : null,
    userId: row.userId,
    customerId: row.customerId ?? contract?.stripeCustomerId,
    subscriptionId: row.subscriptionId ?? contract?.stripeSubscriptionId,
    orderedAt: contract?.withdrawalWaiverAt?.toISOString(),
    termsVersion: contract?.termsVersion,
  };
  return Object.fromEntries(
    Object.entries(facts).flatMap(([key, value]) =>
      value ? [[key, value]] : [],
    ),
  );
}

async function sendConfirmation(
  row: DeclarationRow,
  userId: string,
): Promise<DeclarationRow> {
  // Somebody types an address again and again: the declarations are all taken,
  // the holder is written to a few times a day, and the operator told of the
  // rest.
  if (isReceiptLimited(row) && !(await isReceiptAllowed(userId))) {
    return recordStep(row, { receiptSkippedAt: new Date() });
  }
  const isSent = await confirmToHolder(
    userId,
    (accountName) => holderEmail(row, accountName),
    `cancellation/${row.id}/confirmation`,
  );
  return isSent ? recordStep(row, { confirmedAt: new Date() }) : row;
}

// Both emails are tried, so a refused address of the holder does not keep the
// operator from hearing of it. Each has a mark and a key of its own, so a
// repeat within 24 hours is dropped by Resend. True when none is left to send
// but the daily digest (isForDigest).
export async function sendEmails(
  declaration: DeclarationRow,
): Promise<boolean> {
  let row = declaration;
  if (row.userId && needsConfirmation(row)) {
    row = await sendConfirmation(row, row.userId);
  }
  if (needsOperatorNotice(row) && !isForDigest(row)) {
    const isSent = await notifyOperator({
      subject: noticeSubject(row),
      facts: await operatorFacts(row),
      userId: row.userId,
      idempotencyKey: `cancellation/${row.id}/operator`,
    });
    if (isSent) row = await recordStep(row, { operatorNotifiedAt: new Date() });
  }
  if (needsConfirmation(row)) return false;
  return isForDigest(row) || !needsOperatorNotice(row);
}
