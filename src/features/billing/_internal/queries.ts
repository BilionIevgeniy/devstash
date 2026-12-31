import "server-only";

import type { ContractSnapshot } from "@/features/billing/domain/declaration";
import type { CancellationDeclaration } from "@/generated/prisma/client";
import { prisma } from "@/lib/postgres/prisma";

export async function getStripeCustomerId(
  userId: string,
): Promise<string | null> {
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
    select: { stripeCustomerId: true },
  });
  return subscription?.stripeCustomerId ?? null;
}

/** The subscription row a cancellation decides on; null when there is none. */
export async function getContractSnapshot(
  userId: string,
): Promise<ContractSnapshot | null> {
  return prisma.subscription.findUnique({
    where: { userId },
    select: {
      status: true,
      cancelAtPeriodEnd: true,
      currentPeriodEnd: true,
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      withdrawalWaiverAt: true,
      termsVersion: true,
    },
  });
}

/** A stored cancellation or withdrawal (ADR 0040, ADR 0042). */
export type DeclarationRow = CancellationDeclaration;

// By id, not by user: the address of a declaration may have no account. Called
// by the worker that has just claimed the row.
export async function getDeclaration(
  id: string,
): Promise<DeclarationRow | null> {
  return prisma.cancellationDeclaration.findUnique({ where: { id } });
}

// A cross-user read for the daily job only (ADR 0030, rule 4 of
// architecture-rules.md): the declarations nobody works on, the oldest first.
// The claim checks the same condition again.
export async function getDueDeclarationIds(now: Date): Promise<string[]> {
  const rows = await prisma.cancellationDeclaration.findMany({
    where: {
      handedOverAt: null,
      forDigest: false,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    orderBy: { declaredAt: "asc" },
    select: { id: true },
  });
  return rows.map(({ id }) => id);
}

// Far more than a few IP addresses can send in a day (CANCEL_BY_IP), so made-up
// withdrawals cannot keep a real one waiting; still a small email.
const DIGEST_SIZE = 1_000;

/** The withdrawals that wait for the daily digest, the oldest first. */
export async function getDigestDeclarations(): Promise<DeclarationRow[]> {
  return prisma.cancellationDeclaration.findMany({
    where: { forDigest: true },
    orderBy: [{ declaredAt: "asc" }, { id: "asc" }],
    take: DIGEST_SIZE,
  });
}

export async function countDigestDeclarations(): Promise<number> {
  return prisma.cancellationDeclaration.count({ where: { forDigest: true } });
}

/** An open withdrawal, and whether our row still names its subscription. */
export interface OpenWithdrawal {
  row: DeclarationRow & { settleBy: Date };
  isEnded: boolean;
}

// A cross-user read for the daily job only (ADR 0030, ADR 0043): the open
// withdrawals due since `from`, the most urgent first. The contract has ended
// when no subscription row names it any more: the sync takes the id away when
// Stripe has ended it, and the row goes with its account.
export async function getOpenWithdrawals(
  from: Date,
): Promise<OpenWithdrawal[]> {
  const rows = await prisma.cancellationDeclaration.findMany({
    where: { settleBy: { gte: from } },
    orderBy: [{ settleBy: "asc" }, { id: "asc" }],
  });
  const ids = rows.flatMap(({ subscriptionId }) => subscriptionId ?? []);
  const live = await prisma.subscription.findMany({
    where: { stripeSubscriptionId: { in: ids } },
    select: { stripeSubscriptionId: true },
  });
  const named = new Set(live.map((row) => row.stripeSubscriptionId));
  return rows.flatMap((row) =>
    row.settleBy
      ? [
          {
            row: { ...row, settleBy: row.settleBy },
            isEnded: !named.has(row.subscriptionId),
          },
        ]
      : [],
  );
}

/** A row the daily reconciliation compares with Stripe. */
export interface ReconcileRow {
  customerId: string;
  subscriptionId: string;
}

// A cross-user read for the daily reconciliation only (ADR 0030, rule 4 of
// architecture-rules.md): every row that names a subscription, by id, an order
// no write changes, so the daily start (domain/reconciliation.ts) goes round
// all of them. One row per paying customer, so the list stays small; the job
// acts on each through the sync.
export async function getReconcileRows(): Promise<ReconcileRow[]> {
  const rows = await prisma.subscription.findMany({
    where: {
      stripeCustomerId: { not: null },
      stripeSubscriptionId: { not: null },
    },
    orderBy: { id: "asc" },
    select: { stripeCustomerId: true, stripeSubscriptionId: true },
  });
  return rows.flatMap(({ stripeCustomerId, stripeSubscriptionId }) =>
    stripeCustomerId && stripeSubscriptionId
      ? [{ customerId: stripeCustomerId, subscriptionId: stripeSubscriptionId }]
      : [],
  );
}

/** What a customer's row says, for the reconciliation's second pass. */
export interface RowSubscription {
  subscriptionId: string | null;
  status: string;
}

// The subscription each customer's row holds and its status, for the
// reconciliation's second pass; a customer with no row is missing from the map.
export async function getRowSubscriptions(
  customerIds: string[],
): Promise<Map<string, RowSubscription>> {
  const rows = await prisma.subscription.findMany({
    where: { stripeCustomerId: { in: customerIds } },
    select: {
      stripeCustomerId: true,
      stripeSubscriptionId: true,
      status: true,
    },
  });
  return new Map(
    rows.flatMap(({ stripeCustomerId, stripeSubscriptionId, status }) =>
      stripeCustomerId
        ? [
            [
              stripeCustomerId,
              { subscriptionId: stripeSubscriptionId, status },
            ] as const,
          ]
        : [],
    ),
  );
}
