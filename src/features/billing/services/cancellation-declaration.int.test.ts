import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  seedTenants,
  type Tenants,
} from "../../../../test/integration/fixtures";
import { snapshotTenant } from "../../../../test/integration/snapshot";
import {
  claimDeclaration,
  insertDeclaration,
  LeaseLostError,
  recordStep,
  type NewDeclaration,
} from "@/features/billing/_internal/services/declaration-store";
import { DECLARATION_LEASE_MS } from "@/features/billing/domain/declaration";
import { getContractState } from "@/features/billing/queries";
import {
  acceptDeclaration,
  declareForOwnContract,
  finishDeclarations,
  processCancellationDeclaration,
} from "@/features/billing/services/cancellation-declaration";
import { OPERATOR } from "@/lib/legal/operator";
import { prisma } from "@/lib/postgres/prisma";
import { sendEmail } from "@/lib/vendors/email";
import { consumeRateLimit } from "@/lib/vendors/rate-limit";
import { getStripe } from "@/lib/vendors/stripe";

// Stripe and the emails are mocked; the rows are real. What a killed process
// leaves behind is made by writing the steps it had done and no more.
let t: Tenants;
const DECLARED_AT = new Date("2026-12-25T10:00:00.000Z");
const NOT_SENT = {
  success: false,
  data: null,
  error: "emailSendFailed",
} as const;

// The fake holds what Stripe would: whether the subscription is set to end.
function fakeStripe({ isEnding = false } = {}) {
  let ending = isEnding;
  const update = vi.fn(async () => {
    ending = true;
    return {};
  });
  const retrieve = vi.fn(async (id: string) => ({
    id,
    customer: "cus_test_pro",
    status: "active",
    cancel_at_period_end: ending,
    start_date: 1_790_000_000,
    metadata: {},
    items: { data: [{ current_period_end: 1_800_000_000 }] },
  }));
  vi.mocked(getStripe).mockReturnValue({
    subscriptions: { update, retrieve },
  } as unknown as ReturnType<typeof getStripe>);
  return { update };
}

function declare(email: string, input: Partial<NewDeclaration> = {}) {
  return insertDeclaration(
    { name: "Ada", email, kind: "ordinary", ...input },
    "en",
    DECLARED_AT,
  );
}

const withdrawal = { kind: "withdrawal" } as const;
const forGoodCause = { kind: "extraordinary", reason: "Moved" } as const;

function daysLater(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function runCron(now = new Date()) {
  return finishDeclarations({ now, deadline: Date.now() + 60_000 });
}

const recipients = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m.to);
const sent = () => vi.mocked(sendEmail).mock.calls.map(([mail]) => mail);
const rows = () => prisma.cancellationDeclaration.findMany();

// The mark a worker writes before it calls Stripe, its lease run out since.
async function markAsAttempted(id: string, userId = t.b.userId) {
  await prisma.cancellationDeclaration.update({
    where: { id },
    data: {
      attempts: 1,
      leaseUntil: new Date(Date.now() - 1),
      userId,
      subscriptionId: "sub_test_pro",
      periodEnd: new Date("2027-01-10T00:00:00.000Z"),
    },
  });
}

function setEnding() {
  return prisma.subscription.update({
    where: { userId: t.b.userId },
    data: { cancelAtPeriodEnd: true },
  });
}

beforeEach(async () => {
  t = await seedTenants();
  vi.mocked(sendEmail).mockClear();
});

describe("acceptDeclaration", () => {
  const input = { name: "Ada", email: "nobody@example.com", ...forGoodCause };

  it("stores the declaration, with or without an account", async () => {
    const result = await acceptDeclaration(input, null, "de", DECLARED_AT);

    expect(result.success).toBe(true);
    expect(await rows()).toMatchObject([
      { ...input, locale: "de", declaredAt: DECLARED_AT, attempts: 0 },
    ]);
  });

  it("stores nothing for a refused request", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: DECLARED_AT.getTime() + 60_000,
    });

    const result = await acceptDeclaration(input, null, "de", DECLARED_AT);

    expect(result.error).toBe("tooManyAttempts");
    expect(await rows()).toEqual([]);
  });
});

describe("processCancellationDeclaration", () => {
  it("ends the account's subscription, confirms it and deletes the row", async () => {
    const { update } = fakeStripe();
    const id = await declare(t.b.email);

    await expect(processCancellationDeclaration(id, new Date())).resolves.toBe(
      "finished",
    );

    expect(update).toHaveBeenCalledOnce();
    expect((await getContractState(t.b.userId)).status).toBe("cancelling");
    expect(recipients()).toEqual([t.b.email]);
    expect(vi.mocked(sendEmail).mock.calls[0][0].idempotencyKey).toBe(
      `cancellation/${id}/confirmation`,
    );
    expect(await rows()).toEqual([]);
  });

  it("touches nobody else's contract, and forgets an address with none", async () => {
    const { update } = fakeStripe();
    const before = await snapshotTenant(t.b.userId);

    for (const email of [t.a.email, "nobody@example.com"]) {
      const id = await declare(email);
      await processCancellationDeclaration(id, new Date());
    }

    expect(update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await snapshotTenant(t.b.userId)).toEqual(before);
    expect(await rows()).toEqual([]);
  });

  it("confirms nothing for a contract already ending, but tells the operator of good cause", async () => {
    const { update } = fakeStripe({ isEnding: true });
    await setEnding();
    await processCancellationDeclaration(await declare(t.b.email), new Date());
    expect(sendEmail).not.toHaveBeenCalled();

    await processCancellationDeclaration(
      await declare(t.b.email, forGoodCause),
      new Date(),
    );

    expect(update).not.toHaveBeenCalled();
    expect(recipients()).toEqual([OPERATOR.email]);
  });

  it("never carries the visitor's words to the holder, only to the operator", async () => {
    fakeStripe();
    const id = await declare(t.b.email, {
      kind: "extraordinary",
      name: "Visit https://evil.test",
      reason: "Sign in at https://evil.test",
    });

    await processCancellationDeclaration(id, new Date());

    const [holder, operator] = vi
      .mocked(sendEmail)
      .mock.calls.map(([mail]) => mail);
    expect(holder.text + holder.html).not.toContain("evil.test");
    expect(operator.text).toContain("Sign in at https://evil.test");
  });

  it("lets only one of two workers at once have the row", async () => {
    const { update } = fakeStripe();
    const id = await declare(t.b.email);

    const outcomes = await Promise.all([
      processCancellationDeclaration(id, new Date()),
      processCancellationDeclaration(id, new Date()),
    ]);

    expect(outcomes.sort()).toEqual(["finished", "skipped"]);
    expect(update).toHaveBeenCalledOnce();
    expect(sendEmail).toHaveBeenCalledOnce();
  });

  it("confirms once when two declarations for one contract run at once", async () => {
    const { update } = fakeStripe();
    const answer = Promise.withResolvers<object>();
    update.mockReturnValue(answer.promise);
    const ids = [
      await declare(t.b.email),
      await declare(t.b.email, forGoodCause),
    ];

    const running = ids.map((id) =>
      processCancellationDeclaration(id, new Date()),
    );
    // Both have written their mark and wait for Stripe.
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
    answer.resolve({});

    expect(await Promise.all(running)).toEqual(["finished", "finished"]);
    expect(recipients().sort()).toEqual([OPERATOR.email, t.b.email].sort());
    expect(await rows()).toEqual([]);
  });

  it("lets a worker that lost its lease write nothing", async () => {
    const id = await declare(t.b.email);
    const start = new Date();
    const first = await claimDeclaration(id, start);
    const second = await claimDeclaration(
      id,
      new Date(start.getTime() + DECLARATION_LEASE_MS + 1),
    );

    expect(second).not.toBeNull();
    await expect(
      recordStep(first!, { confirmedAt: new Date() }),
    ).rejects.toBeInstanceOf(LeaseLostError);
    expect((await rows())[0].confirmedAt).toBeNull();
  });
});

describe("finishDeclarations", () => {
  it("finishes a declaration whose work never ran", async () => {
    const { update } = fakeStripe();
    await declare(t.b.email, forGoodCause);

    const report = await runCron();

    expect(report).toMatchObject({
      counts: { finished: 1, left: 0 },
      stoppedEarly: false,
    });
    expect(update).toHaveBeenCalledOnce();
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);
    expect(await rows()).toEqual([]);
  });

  it("confirms what a run killed after Stripe's answer had ended", async () => {
    const { update } = fakeStripe({ isEnding: true });
    await markAsAttempted(await declare(t.b.email));
    await setEnding();

    await runCron();

    expect(update).not.toHaveBeenCalled();
    expect(recipients()).toEqual([t.b.email]);
    expect(await rows()).toEqual([]);
  });

  it("asks Stripe again when the killed run had not reached it", async () => {
    const { update } = fakeStripe();
    await markAsAttempted(await declare(t.b.email));

    await runCron();

    expect(update).toHaveBeenCalledOnce();
    expect(recipients()).toEqual([t.b.email]);
  });

  it("still tells the operator when the account was deleted since", async () => {
    fakeStripe();
    await markAsAttempted(await declare(t.b.email, forGoodCause));
    await prisma.user.delete({ where: { id: t.b.userId } });

    await runCron();

    expect(recipients()).toEqual([OPERATOR.email]);
    expect(await rows()).toEqual([]);
  });

  it("goes by the marked account, not by the address's new one", async () => {
    const { update } = fakeStripe();
    // The address of the declaration is B's by now; the mark names a user who
    // is gone and a subscription that is not B's.
    const id = await declare(t.b.email);
    await markAsAttempted(id, "deleted-user");
    const before = await snapshotTenant(t.b.userId);

    await runCron();

    expect(update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
    expect(await snapshotTenant(t.b.userId)).toEqual(before);
  });

  it("confirms one of several declarations for the same contract", async () => {
    fakeStripe();
    for (let i = 0; i < 3; i += 1) {
      await markAsAttempted(await declare(t.b.email));
    }

    const report = await runCron();

    expect(report.counts.finished).toBe(3);
    expect(recipients()).toEqual([t.b.email]);
  });

  it("still tells the operator when the contract ended before the late run", async () => {
    fakeStripe();
    await declare(t.b.email, forGoodCause);
    await prisma.subscription.update({
      where: { userId: t.b.userId },
      data: {
        status: "canceled",
        stripeSubscriptionId: null,
        currentPeriodEnd: new Date("2026-12-26T00:00:00.000Z"),
      },
    });

    await runCron();

    expect(recipients()).toEqual([OPERATOR.email]);
    expect(await rows()).toEqual([]);
  });

  it("leaves a row somebody works on alone", async () => {
    const id = await declare(t.b.email);
    await claimDeclaration(id, new Date());

    const report = await runCron();

    expect(report.counts).toMatchObject({ finished: 0, failed: 0 });
    expect(await rows()).toHaveLength(1);
  });

  it("stops before its time is up and says what is left", async () => {
    await declare(t.b.email);

    const report = await finishDeclarations({
      now: new Date(),
      deadline: Date.now() + 1_000,
    });

    expect(report).toMatchObject({ counts: { left: 1 }, stoppedEarly: true });
    expect((await rows())[0].attempts).toBe(0);
  });
});

describe("a declaration that fails", () => {
  it("repeats only the email that did not go out", async () => {
    const { update } = fakeStripe();
    const id = await declare(t.b.email, forGoodCause);
    // The holder's address is refused; the operator still hears of it.
    vi.mocked(sendEmail).mockResolvedValueOnce(NOT_SENT);

    await expect(processCancellationDeclaration(id, new Date())).resolves.toBe(
      "failed",
    );
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);

    vi.mocked(sendEmail).mockClear();
    await processCancellationDeclaration(id, daysLater(1));

    expect(update).toHaveBeenCalledOnce();
    expect(recipients()).toEqual([t.b.email]);
    expect(await rows()).toEqual([]);
  });

  it("goes to the operator once after the second attempt, then is left alone and deleted after 30 days", async () => {
    const { update } = fakeStripe();
    update.mockRejectedValue(new Error("Stripe is down"));
    const id = await declare(t.b.email);

    await processCancellationDeclaration(id, new Date());
    expect(sendEmail).not.toHaveBeenCalled();

    await expect(
      processCancellationDeclaration(id, daysLater(1)),
    ).resolves.toBe("handedOver");
    const [notice] = vi.mocked(sendEmail).mock.calls[0];
    expect(notice.to).toBe(OPERATOR.email);
    expect(notice.text).toContain(t.b.email);

    await runCron(daysLater(2));
    expect(sendEmail).toHaveBeenCalledOnce();
    expect(await rows()).toHaveLength(1);

    const report = await runCron(daysLater(31));
    expect(report.counts.purged).toBe(1);
    expect(await rows()).toEqual([]);
  });

  it("tries the hand-over again when its email did not go out", async () => {
    const { update } = fakeStripe();
    const id = await declare(t.b.email);
    await prisma.cancellationDeclaration.update({
      where: { id },
      data: { attempts: 2 },
    });
    vi.mocked(sendEmail).mockResolvedValueOnce(NOT_SENT);

    await expect(processCancellationDeclaration(id, new Date())).resolves.toBe(
      "failed",
    );
    await expect(
      processCancellationDeclaration(id, daysLater(1)),
    ).resolves.toBe("handedOver");
    expect(update).not.toHaveBeenCalled();
  });
});

describe("a withdrawal (§ 356a BGB)", () => {
  it("signed out: changes nothing in the contract, acknowledges it and tells the operator", async () => {
    const { update } = fakeStripe();
    const id = await declare(t.b.email, { ...withdrawal, name: "evil.test" });

    await expect(processCancellationDeclaration(id, new Date())).resolves.toBe(
      "finished",
    );

    expect(update).not.toHaveBeenCalled();
    expect((await getContractState(t.b.userId)).status).toBe("live");
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);
    const [holder, operator] = sent();
    expect(holder.subject).toContain("withdrawal");
    expect(holder.text + holder.html).not.toContain("evil.test");
    expect(operator.subject).toContain("refund");
    expect(operator.text).toContain("not verified");
    expect(operator.text).toContain("refundBy: 2027-01-08T10:00:00.000Z");
    expect(operator.text).toContain("sub_test_pro");
    expect(operator.text).toContain("contract: untouched");
    expect(holder.text).toContain("nothing changes in your subscription");
    // Open until it is settled, and out of the workers' reach.
    expect(await rows()).toMatchObject([
      {
        effect: "untouched",
        customerId: "cus_test_pro",
        subscriptionId: "sub_test_pro",
        settleBy: new Date("2027-01-08T10:00:00.000Z"),
      },
    ]);
    expect((await rows())[0].handedOverAt).not.toBeNull();
    await expect(
      processCancellationDeclaration(id, daysLater(1)),
    ).resolves.toBe("skipped");
  });

  it("is acknowledged on a contract that already ends", async () => {
    const { update } = fakeStripe({ isEnding: true });
    await setEnding();

    await processCancellationDeclaration(
      await declare(t.b.email, withdrawal),
      new Date(),
    );

    expect(update).not.toHaveBeenCalled();
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);
  });

  it("reaches the operator when it meets no account, no contract or no paid one", async () => {
    const { update } = fakeStripe();
    const before = await snapshotTenant(t.b.userId);
    await prisma.subscription.create({
      data: { userId: t.a.userId, status: "incomplete" },
    });

    for (const email of ["nobody@example.com", t.a.email]) {
      await processCancellationDeclaration(
        await declare(email, withdrawal),
        new Date(),
      );
    }

    // The account that exists hears at once; the operator once a day.
    expect(recipients()).toEqual([t.a.email]);
    expect(update).not.toHaveBeenCalled();
    expect(await snapshotTenant(t.b.userId)).toEqual(before);

    vi.mocked(sendEmail).mockClear();
    const report = await runCron();
    expect(report.counts).toMatchObject({ digest: 2, finished: 0 });
    expect(recipients()).toEqual([OPERATOR.email]);
    expect(sent()[0].text).toContain("nobody@example.com");
    expect(sent()[0].text).toContain(t.a.userId);
    expect(await rows()).toEqual([]);
  });

  it("is taken, but not mailed to the holder again, when a stranger repeats it", async () => {
    fakeStripe({ isEnding: true });
    await setEnding();
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: 0,
    });

    const id = await declare(t.b.email, withdrawal);
    await expect(processCancellationDeclaration(id, new Date())).resolves.toBe(
      "finished",
    );
    expect(recipients()).toEqual([OPERATOR.email]);
    expect(sent()[0].text).toContain("acknowledged: no");
  });

  it("tells in the digest who was not written to, and lets no name forge a field", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: 0,
    });
    const id = await declare(t.a.email, {
      ...withdrawal,
      name: 'Ada\n"userId":"somebody-else',
    });
    await processCancellationDeclaration(id, new Date());
    expect(sendEmail).not.toHaveBeenCalled();

    await runCron();
    const line = sent()[0]
      .text.split("\n")
      .find((l) => l.startsWith(id));
    expect(JSON.parse(line!.slice(`${id}: `.length))).toMatchObject({
      userId: t.a.userId,
      acknowledged: false,
      refundBy: "2027-01-08T10:00:00.000Z",
      name: 'Ada\n"userId":"somebody-else',
    });
  });

  it("keeps the digest for the next day when it does not go out", async () => {
    await processCancellationDeclaration(
      await declare("nobody@example.com", withdrawal),
      new Date(),
    );
    vi.mocked(sendEmail).mockResolvedValueOnce(NOT_SENT);

    expect((await runCron()).counts.digest).toBe(0);
    expect(await rows()).toHaveLength(1);
    expect((await runCron()).counts.digest).toBe(1);
    expect(await rows()).toEqual([]);
  });

  it("goes to the operator when the code does not know its kind", async () => {
    fakeStripe();
    const id = await declare(t.b.email);
    await prisma.cancellationDeclaration.update({
      where: { id },
      data: { kind: "later" },
    });

    await processCancellationDeclaration(id, new Date());
    await processCancellationDeclaration(id, daysLater(1));

    expect(recipients()).toEqual([OPERATOR.email]);
    expect(sent()[0].text).toContain("kind: later");
  });
});

async function workAgainNextDay() {
  const [{ id }] = await rows();
  await processCancellationDeclaration(id, daysLater(1));
}

describe("declareForOwnContract", () => {
  const declareOwn = (
    userId: string,
    input: Parameters<typeof declareForOwnContract>[1],
  ) => declareForOwnContract(userId, input, "en", DECLARED_AT);

  it("withdraws B's contract with the name B confirmed, and never for A", async () => {
    const { update } = fakeStripe();
    await declareOwn(t.b.userId, { ...withdrawal, name: "Bea B." });

    expect(update).toHaveBeenCalledOnce();
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);
    expect(sent()[0].text).toContain("Name: Bea B.");
    expect(sent()[1].text).toContain("signed in");

    vi.mocked(sendEmail).mockClear();
    const before = await snapshotTenant(t.b.userId);
    await declareOwn(t.a.userId, { ...withdrawal, name: "Ann" });

    expect(update).toHaveBeenCalledOnce();
    expect(recipients()).toEqual([t.a.email, OPERATOR.email]);
    expect(await snapshotTenant(t.b.userId)).toEqual(before);
  });

  it("keeps the declaration when Stripe is down, and finishes it the next day", async () => {
    const { update } = fakeStripe();
    update.mockRejectedValueOnce(new Error("Stripe is down"));

    const result = await declareOwn(t.b.userId, {
      ...withdrawal,
      name: "Bea",
    });

    expect(result.success).toBe(true);
    expect(await rows()).toMatchObject([
      { signedIn: true, userId: t.b.userId, attempts: 1 },
    ]);

    await workAgainNextDay();
    expect(recipients()).toEqual([t.b.email, OPERATOR.email]);
    expect(await rows()).toMatchObject([{ effect: "cancelled" }]);
    expect((await rows())[0].settleBy).not.toBeNull();
  });

  it("repeats a notice of good cause that did not go out", async () => {
    fakeStripe();
    vi.mocked(sendEmail)
      .mockResolvedValueOnce({ success: true, data: null, error: null })
      .mockResolvedValueOnce(NOT_SENT);

    await declareOwn(t.b.userId, forGoodCause);
    expect(await rows()).toHaveLength(1);

    vi.mocked(sendEmail).mockClear();
    await workAgainNextDay();
    expect(recipients()).toEqual([OPERATOR.email]);
    expect(sent()[0].text).toContain("reason: Moved");
  });

  it("stores nothing over the limit", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValueOnce({
      success: false,
      remaining: 0,
      reset: DECLARED_AT.getTime() + 60_000,
    });
    const result = await declareOwn(t.b.userId, withdrawal);
    expect(result.error).toBe("tooManyAttempts");
    expect(await rows()).toEqual([]);
  });
});

describe("an open withdrawal (ADR 0043)", () => {
  // Declared on 2026-12-25, so the refund is due on 2027-01-08.
  const DUE_WEEK = new Date("2027-01-02T03:00:00.000Z");
  const EARLY = new Date("2026-12-27T03:00:00.000Z");
  const refund = (customer: string, status = "succeeded") => ({
    customer,
    status,
    created: Date.parse("2026-12-28T10:00:00.000Z") / 1000,
  });

  function stripeSays({
    refunds = [] as object[],
    metadata = {} as Record<string, string>,
    list = async () => ({ data: refunds, has_more: false }),
  } = {}) {
    vi.mocked(getStripe).mockReturnValue({
      refunds: { list: vi.fn(list) },
      subscriptions: { retrieve: vi.fn(async () => ({ metadata })) },
    } as unknown as ReturnType<typeof getStripe>);
  }

  async function open(email = t.b.email) {
    fakeStripe();
    const id = await declare(email, withdrawal);
    await processCancellationDeclaration(id, new Date());
    vi.mocked(sendEmail).mockClear();
    return id;
  }

  const endContract = () =>
    prisma.subscription.update({
      where: { userId: t.b.userId },
      data: { status: "canceled", stripeSubscriptionId: null },
    });

  it("is settled by the end of the contract and a refund, and not by one of them", async () => {
    await open();
    stripeSays({ refunds: [refund("cus_test_pro")] });
    expect((await runCron(EARLY)).counts.settled).toBe(0);

    await endContract();
    stripeSays({
      refunds: [refund("cus_other"), refund("cus_test_pro", "failed")],
    });
    expect((await runCron(EARLY)).counts.settled).toBe(0);
    expect(await rows()).toHaveLength(1);

    stripeSays({ refunds: [refund("cus_test_pro")] });
    expect((await runCron(EARLY)).counts.settled).toBe(1);
    expect(await rows()).toEqual([]);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("is settled after the account was deleted, too", async () => {
    await open();
    await prisma.user.delete({ where: { id: t.b.userId } });
    stripeSays({ refunds: [refund("cus_test_pro")] });

    expect((await runCron(EARLY)).counts.settled).toBe(1);
  });

  it("is not kept open by a new order of the same user", async () => {
    await open();
    await prisma.subscription.update({
      where: { userId: t.b.userId },
      data: { stripeSubscriptionId: "sub_new" },
    });
    stripeSays({ refunds: [refund("cus_test_pro")] });

    expect((await runCron(EARLY)).counts.settled).toBe(1);
  });

  it("reminds the operator from a week before, once a day at most, with what is missing", async () => {
    const id = await open();
    stripeSays();
    expect((await runCron(EARLY)).counts.reminded).toBe(0);

    expect((await runCron(DUE_WEEK)).counts.reminded).toBe(1);
    expect((await runCron(DUE_WEEK)).counts.reminded).toBe(0);

    expect(recipients()).toEqual([OPERATOR.email]);
    const line = sent()[0]
      .text.split("\n")
      .find((l) => l.startsWith(id));
    expect(JSON.parse(line!.slice(`${id}: `.length))).toMatchObject({
      daysLeft: 6,
      subscriptionEnded: false,
      refunded: false,
      signedIn: false,
    });
  });

  it("deletes nothing and says so when Stripe does not answer", async () => {
    await open();
    await endContract();
    stripeSays({
      list: async () => {
        throw new Error("Stripe is down");
      },
    });

    expect((await runCron(DUE_WEEK)).counts).toMatchObject({
      settled: 0,
      reminded: 1,
    });
    expect(sent()[0].text).toContain('"refunded":"unknown"');
    expect(await rows()).toHaveLength(1);
  });

  it("is closed by the operator's mark with its own id, not another's", async () => {
    const id = await open();
    stripeSays({ metadata: { withdrawalClosed: "another" } });
    expect((await runCron(DUE_WEEK)).counts.closed).toBe(0);

    stripeSays({ metadata: { withdrawalClosed: id } });
    const later = new Date("2027-01-05T03:00:00.000Z");
    expect((await runCron(later)).counts.closed).toBe(1);
    expect(await rows()).toEqual([]);
  });

  it("keeps its ids when a later declaration ends the contract", async () => {
    const { update } = fakeStripe();
    update.mockRejectedValue(new Error("Stripe is down"));
    const first = await declare(t.b.email, { ...withdrawal });
    await prisma.cancellationDeclaration.update({
      where: { id: first },
      data: { signedIn: true, userId: t.b.userId },
    });
    await processCancellationDeclaration(first, new Date());
    await expect(
      processCancellationDeclaration(first, daysLater(1)),
    ).resolves.toBe("handedOver");

    fakeStripe();
    await processCancellationDeclaration(await declare(t.b.email), new Date());
    expect(await rows()).toMatchObject([
      { id: first, customerId: "cus_test_pro", subscriptionId: "sub_test_pro" },
    ]);

    await endContract();
    stripeSays({ refunds: [refund("cus_test_pro")] });
    expect((await runCron(EARLY)).counts.settled).toBe(1);
  });

  it("does not hold up a cancellation, and ends 30 days after the hand-over", async () => {
    await open();
    await declare(t.a.email);
    stripeSays({
      list: async () => {
        throw new Error("Stripe is down");
      },
    });
    expect((await runCron()).counts.finished).toBe(1);

    expect((await runCron(daysLater(31))).counts.purged).toBe(1);
    expect(await rows()).toEqual([]);
  });
});
