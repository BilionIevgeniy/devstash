import "server-only";

import { getDeclaration } from "@/features/billing/_internal/queries";
import type { DeclarationRow } from "@/features/billing/_internal/queries";
import {
  handedOverCutoff,
  leaseEnd,
  type DeclarationEffect,
} from "@/features/billing/domain/declaration";
import type { CancellationDeclarationInput } from "@/features/billing/schemas";
import type { Locale } from "@/i18n/config";
import { prisma } from "@/lib/postgres/prisma";

// The writes of a stored § 312k declaration (ADR 0040). They are scoped by the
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

export async function insertDeclaration(
  input: CancellationDeclarationInput,
  locale: Locale,
  declaredAt: Date,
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
    | "subscriptionId"
    | "effect"
    | "periodEnd"
    | "confirmedAt"
    | "operatorNotifiedAt"
    | "handedOverAt"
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
// contract already ending. The write needs the row's own mark, so two workers
// at once cannot both win.
export async function recordCancelled(
  row: DeclarationRow,
  periodEnd: Date | null,
): Promise<DeclarationRow> {
  const effect: DeclarationEffect = "cancelled";
  const { subscriptionId } = row;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.cancellationDeclaration.updateMany({
      where: { ...held(row), subscriptionId },
      data: { effect, periodEnd },
    });
    if (count === 0) throw new LeaseLostError();
    await tx.cancellationDeclaration.updateMany({
      where: { subscriptionId, effect: null, id: { not: row.id } },
      data: { subscriptionId: null, userId: null, periodEnd: null },
    });
  });
  return { ...row, effect, periodEnd };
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
