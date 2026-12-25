import { describe, expect, it } from "vitest";
import {
  contractStep,
  needsConfirmation,
  needsOperatorNotice,
  type ContractSnapshot,
} from "@/features/billing/domain/declaration";

const DECLARED_AT = new Date("2026-12-25T10:00:00.000Z");
const LIVE: ContractSnapshot = {
  status: "active",
  cancelAtPeriodEnd: false,
  currentPeriodEnd: new Date("2027-01-10T00:00:00.000Z"),
  stripeCustomerId: "cus_1",
  stripeSubscriptionId: "sub_1",
  withdrawalWaiverAt: new Date("2026-12-10T00:00:00.000Z"),
};
const ENDING = { ...LIVE, cancelAtPeriodEnd: true };
const fresh = { declaredAt: DECLARED_AT, subscriptionId: null };
const marked = { declaredAt: DECLARED_AT, subscriptionId: "sub_1" };

describe("contractStep, first run", () => {
  it.each([
    ["no subscription row", null, "none"],
    [
      "a contract over before the declaration",
      {
        ...LIVE,
        status: "canceled",
        stripeSubscriptionId: null,
        currentPeriodEnd: new Date("2026-12-24T00:00:00.000Z"),
      },
      "none",
    ],
    [
      "a contract that ended between the declaration and a late run",
      { ...LIVE, status: "canceled", stripeSubscriptionId: null },
      "already",
    ],
    ["a running contract", LIVE, "cancel"],
    ["a contract already ending", ENDING, "already"],
    [
      "a contract ordered after the declaration",
      { ...LIVE, withdrawalWaiverAt: new Date("2026-12-25T11:00:00.000Z") },
      "none",
    ],
    [
      "a contract older than the order step, with no consent",
      { ...LIVE, withdrawalWaiverAt: null },
      "cancel",
    ],
  ] as const)("%s", (_, contract, expected) => {
    expect(contractStep(fresh, contract)).toBe(expected);
  });
});

describe("contractStep, after a run that was about to cancel", () => {
  it.each([
    ["Stripe was not reached: it still runs", LIVE, "cancel"],
    ["Stripe was reached: it ends now", ENDING, "cancelled"],
    ["the account is gone", null, "cancelled"],
    [
      "another contract took its place",
      { ...LIVE, stripeSubscriptionId: "sub_2" },
      "cancelled",
    ],
    ["it became unpaid", { ...LIVE, status: "unpaid" }, "cancel"],
    ["it was paused", { ...LIVE, status: "paused" }, "cancel"],
  ] as const)("%s", (_, contract, expected) => {
    expect(contractStep(marked, contract)).toBe(expected);
  });
});

describe("the emails a declaration still needs", () => {
  it("confirms only what it ended, and once", () => {
    const row = { effect: "cancelled", confirmedAt: null };
    expect(needsConfirmation(row)).toBe(true);
    expect(needsConfirmation({ ...row, effect: "already" })).toBe(false);
    expect(needsConfirmation({ ...row, confirmedAt: DECLARED_AT })).toBe(false);
  });

  it("tells the operator of good cause only, and once", () => {
    const row = { kind: "extraordinary", operatorNotifiedAt: null };
    expect(needsOperatorNotice(row)).toBe(true);
    expect(needsOperatorNotice({ ...row, kind: "ordinary" })).toBe(false);
    expect(
      needsOperatorNotice({ ...row, operatorNotifiedAt: DECLARED_AT }),
    ).toBe(false);
  });
});
