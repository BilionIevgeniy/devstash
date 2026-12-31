import "server-only";

import { getDeclaration } from "@/features/billing/_internal/queries";
import type { DeclarationRow } from "@/features/billing/_internal/queries";
import {
  handedOverCutoff,
  leaseEnd,
  type DeclarationEffect,
  type DeclarationKind,
} from "@/features/billing/domain/declaration";
import type { Locale } from "@/i18n/config";
import {
  LOCKED_TRANSACTION,
  lockForTransaction,
} from "@/lib/postgres/advisory-lock";
import { prisma } from "@/lib/postgres/prisma";

// The writes of a stored declaration (ADR 0040, ADR 0042). They are scoped by the
// row's id, never by a user: the address may have no account. After the claim
// every write also names the lease its worker holds, so a worker that lost it
// writes nothing.

/** The lease ran out and another worker has the row, or the row is gone. */
export class LeaseLostError extends Error {
  constructor() {
    super("The declaration's lease was lost");
    this.name = "LeaseLostError";
  }
}

export interface NewDeclaration {
  email: string;
  name: string;
  kind: DeclarationKind;
  reason?: string;
}

/** `ownerId` is the user of the session, when the declaration is their own. */
export async function insertDeclaration(
  input: NewDeclaration,
  locale: Locale,
  declaredAt: Date,
  ownerId: string | null = null,
): Promise<string> {
  const { email, name, kind, reason } = input;
  const row = await prisma.cancellationDeclaration.create({
    data: {
      email,
      name,
      kind,
      reason: kind === "extraordinary" ? reason : null,
      locale,
      declaredAt,
      signedIn: ownerId !== null,
      userId: ownerId,
    },
    select: { id: true },
  });
  return row.id;
}

// One conditional update, so of two workers at once only one gets the row. The
// attempt is counted here: a run that is killed counts too.
export async function claimDeclaration(
  id: string,
  now: Date,
): Promise<DeclarationRow | null> {
  const { count } = await prisma.cancellationDeclaration.updateMany({
    where: {
      id,
      handedOverAt: null,
      forDigest: false,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: { leaseUntil: leaseEnd(now), attempts: { increment: 1 } },
  });
  return count === 1 ? getDeclaration(id) : null;
}

function held(row: DeclarationRow) {
  return { id: row.id, leaseUntil: row.leaseUntil };
}

type StepData = Partial<
  Pick<
    DeclarationRow,
    | "userId"
    | "customerId"
    | "subscriptionId"
    | "effect"
    | "periodEnd"
    | "confirmedAt"
    | "operatorNotifiedAt"
    | "handedOverAt"
    | "receiptSkippedAt"
    | "forDigest"
    | "settleBy"
  >
>;

/** Writes a step and returns the row with it. */
export async function recordStep(
  row: DeclarationRow,
  data: StepData,
): Promise<DeclarationRow> {
  const { count } = await prisma.cancellationDeclaration.updateMany({
    where: held(row),
    data,
  });
  if (count === 0) throw new LeaseLostError();
  return { ...row, ...data };
}

// Of several declarations for one contract only one ended it and is confirmed:
// the others lose their mark in the same transaction, so their next run finds a
// contract already ending. The write needs the row's own mark, so of two workers
// at once only one wins; the other still holds its lease and goes on as for a
// contract already ending. The lock keeps them from waiting for each other.
export async function recordCancelled(
  row: DeclarationRow,
  periodEnd: Date | null,
): Promise<DeclarationRow> {
  const effect: DeclarationEffect = "cancelled";
  const { subscriptionId } = row;
  const won = await prisma.$transaction(async (tx) => {
    await lockForTransaction(tx, `cancellation:${subscriptionId}`);
    const { count } = await tx.cancellationDeclaration.updateMany({
      where: { ...held(row), subscriptionId },
      data: { effect, periodEnd },
    });
    if (count === 0) return false;
    // Not one the operator has: an open withdrawal is followed by its ids.
    const others = {
      subscriptionId,
      effect: null,
      handedOverAt: null,
      id: { not: row.id },
    };
    // The account of a signed-in declaration comes from its session, not from
    // the mark, so it stays.
    await tx.cancellationDeclaration.updateMany({
      where: { ...others, signedIn: false },
      data: { userId: null },
    });
    await tx.cancellationDeclaration.updateMany({
      where: others,
      data: { customerId: null, subscriptionId: null, periodEnd: null },
    });
    return true;
  }, LOCKED_TRANSACTION);
  if (won) return { ...row, effect, periodEnd };
  // Throws when it was the lease that was lost, not the mark.
  const already: DeclarationEffect = "already";
  const { userId, customerId } = row;
  return recordStep(row, {
    userId,
    customerId,
    subscriptionId,
    effect: already,
    periodEnd,
  });
}

/** A finished declaration is deleted: its emails and Stripe carry the rest. */
export async function deleteDeclaration(row: DeclarationRow): Promise<void> {
  const { count } = await prisma.cancellationDeclaration.deleteMany({
    where: held(row),
  });
  if (count === 0) throw new LeaseLostError();
}

/** Deletes what the operator got more than HANDED_OVER_DAYS ago. */
export async function purgeHandedOver(now: Date): Promise<number> {
  const { count } = await prisma.cancellationDeclaration.deleteMany({
    where: { handedOverAt: { lt: handedOverCutoff(now) } },
  });
  return count;
}

/** Deletes the withdrawals a digest carried. */
export async function deleteDigested(ids: string[]): Promise<void> {
  await prisma.cancellationDeclaration.deleteMany({
    where: { id: { in: ids }, forDigest: true },
  });
}

// The writes below come after the lease: an open withdrawal is nobody's work.
// Each names `settleBy`, so it can reach no other declaration.

/** Deletes an open withdrawal that is settled, or closed by the operator. */
export async function deleteOpenWithdrawals(ids: string[]): Promise<void> {
  await prisma.cancellationDeclaration.deleteMany({
    where: { id: { in: ids }, settleBy: { not: null } },
  });
}

export async function markReminded(ids: string[], now: Date): Promise<void> {
  await prisma.cancellationDeclaration.updateMany({
    where: { id: { in: ids }, settleBy: { not: null } },
    data: { remindedAt: now },
  });
}
