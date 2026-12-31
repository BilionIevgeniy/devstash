import { describe, expect, it } from "vitest";
import {
  contractStep,
  declarationKind,
  isForDigest,
  isReceiptLimited,
  nameForHolder,
  needsConfirmation,
  mayEndContract,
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
  termsVersion: "2026-12-31",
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

const FORM = {
  kind: "ordinary",
  signedIn: false,
  userId: "user-1",
  effect: "cancelled",
  confirmedAt: null,
  receiptSkippedAt: null,
  operatorNotifiedAt: null,
};

describe("needsConfirmation", () => {
  it.each([
    ["a cancellation from the form that ended the contract", {}, true],
    ["one that changed nothing", { effect: "already" }, false],
    [
      "the holder's own for good cause on a contract already ending",
      { kind: "extraordinary", signedIn: true, effect: "already" },
      true,
    ],
    [
      "a withdrawal of a contract already ending",
      { kind: "withdrawal", effect: "already" },
      true,
    ],
    [
      "a withdrawal by an account with no contract",
      { kind: "withdrawal", effect: "none" },
      true,
    ],
    [
      "a withdrawal for an address with no account",
      { kind: "withdrawal", effect: "none", userId: null },
      false,
    ],
    ["one confirmed before", { confirmedAt: DECLARED_AT }, false],
    [
      "one whose email was held back",
      { kind: "withdrawal", receiptSkippedAt: DECLARED_AT },
      false,
    ],
  ])("%s", (_, row, expected) => {
    expect(needsConfirmation({ ...FORM, ...row })).toBe(expected);
  });
});

describe("needsOperatorNotice", () => {
  it.each([
    ["an ordinary cancellation", {}, false],
    ["one for good cause", { kind: "extraordinary" }, true],
    [
      "one for good cause that met no contract",
      { kind: "extraordinary", effect: "none" },
      false,
    ],
    [
      "a withdrawal that met no contract",
      { kind: "withdrawal", effect: "none" },
      true,
    ],
    ["a kind this code does not know", { kind: "later" }, true],
    [
      "one the operator heard of",
      { kind: "withdrawal", operatorNotifiedAt: DECLARED_AT },
      false,
    ],
  ])("%s", (_, row, expected) => {
    expect(needsOperatorNotice({ ...FORM, ...row })).toBe(expected);
  });
});

describe("what a stranger can do through the open form", () => {
  it("repeats a name to the holder only when it is the account's", () => {
    const row = { name: " ada LOVELACE ", signedIn: false };
    expect(nameForHolder(row, "Ada Lovelace")).toBe(row.name);
    expect(nameForHolder({ ...row, name: "evil.test" }, "Ada")).toBeNull();
    expect(nameForHolder(row, null)).toBeNull();
    expect(nameForHolder({ name: "Ada L.", signedIn: true }, "Ada")).toBe(
      "Ada L.",
    );
  });

  it("limits the emails that answer nothing done, never the holder's own", () => {
    expect(isReceiptLimited({ ...FORM, effect: "already" })).toBe(true);
    expect(isReceiptLimited({ ...FORM, effect: "cancelled" })).toBe(false);
    expect(
      isReceiptLimited({ ...FORM, effect: "already", signedIn: true }),
    ).toBe(false);
  });
});

it("keeps for the digest only what the open form sent and met nothing", () => {
  const nothing = { kind: "withdrawal", signedIn: false, effect: "none" };
  expect(isForDigest(nothing)).toBe(true);
  expect(isForDigest({ ...nothing, signedIn: true })).toBe(false);
  expect(isForDigest({ ...nothing, effect: "already" })).toBe(false);
  expect(isForDigest({ ...nothing, kind: "extraordinary" })).toBe(false);
});

it("refuses a kind it does not know", () => {
  expect(declarationKind("withdrawal")).toBe("withdrawal");
  expect(() => declarationKind("later")).toThrow("unknown kind");
});

it("lets only the holder, signed in, change a contract by a withdrawal", () => {
  expect(mayEndContract({ kind: "withdrawal", signedIn: false })).toBe(false);
  expect(mayEndContract({ kind: "withdrawal", signedIn: true })).toBe(true);
  expect(mayEndContract({ kind: "ordinary", signedIn: false })).toBe(true);
});
