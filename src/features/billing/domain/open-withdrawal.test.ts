import { describe, expect, it } from "vitest";

import {
  daysLeft,
  isFollowed,
  isMarkedClosed,
  isRefunded,
  isReminderDue,
  refundDeadline,
  reminderCutoff,
} from "@/features/billing/domain/open-withdrawal";

const day = (text: string, time = "03:00") =>
  new Date(`2027-01-${text}T${time}:00.000Z`);
const DECLARED_AT = new Date("2027-01-01T10:00:00.000Z");
const SETTLE_BY = refundDeadline(DECLARED_AT); // 2027-01-15
const ROW = {
  settleBy: SETTLE_BY,
  remindedAt: null as Date | null,
  effect: "cancelled",
  periodEnd: null as Date | null,
};

it("gives fourteen days for the refund and counts them by the calendar", () => {
  expect(SETTLE_BY).toEqual(day("15", "10:00"));
  expect(daysLeft(SETTLE_BY, day("08", "23:59"))).toBe(7);
  expect(daysLeft(SETTLE_BY, day("17"))).toBe(-2);
});

describe("isFollowed", () => {
  const row = { kind: "withdrawal", effect: "untouched", subscriptionId: "s" };
  it.each([
    ["a withdrawal that names a contract", {}, true],
    ["one whose work failed half way", { effect: null }, true],
    ["one that met no contract", { effect: "none" }, false],
    ["one of a contract already over", { subscriptionId: null }, false],
    ["a cancellation", { kind: "extraordinary" }, false],
  ])("%s", (_, change, expected) => {
    expect(isFollowed({ ...row, ...change })).toBe(expected);
  });
});

describe("isReminderDue", () => {
  it.each([
    ["eight days before", day("07"), {}, false],
    ["a week before", day("08"), {}, true],
    [
      "two days after the last one",
      day("10"),
      { remindedAt: day("08") },
      false,
    ],
    [
      "three days after, though earlier in the day",
      day("11", "02:50"),
      { remindedAt: day("08") },
      true,
    ],
    [
      "on the last day, a day after the last one",
      day("15"),
      { remindedAt: day("14") },
      true,
    ],
    [
      "twice on the last day",
      day("15", "04:00"),
      { remindedAt: day("15") },
      false,
    ],
    [
      "after a cron that was missed",
      day("13"),
      { remindedAt: day("08") },
      true,
    ],
    ["a week late", day("22"), { remindedAt: day("18") }, true],
    ["later than that", day("23"), { remindedAt: day("18") }, false],
  ])("%s", (_, now, change, expected) => {
    expect(isReminderDue({ ...ROW, ...change }, now)).toBe(expected);
  });

  it("comes before a renewal nobody has stopped", () => {
    const renews = { ...ROW, periodEnd: day("05") };
    expect(isReminderDue({ ...renews, effect: "untouched" }, day("02"))).toBe(
      true,
    );
    // A run that failed has not stopped it either.
    expect(isReminderDue({ ...renews, effect: null }, day("02"))).toBe(true);
    expect(isReminderDue(renews, day("02"))).toBe(false);
  });

  it("asks the database for no older rows than it reminds of", () => {
    expect(SETTLE_BY >= reminderCutoff(day("22"))).toBe(true);
    expect(SETTLE_BY >= reminderCutoff(day("23"))).toBe(false);
  });
});

it("reminds on the first run after a last day that was missed", () => {
  const row = { ...ROW, remindedAt: day("14") };
  expect(isReminderDue(row, day("16"))).toBe(true);
  expect(isReminderDue({ ...row, remindedAt: day("16") }, day("17"))).toBe(
    false,
  );
});

it("finds a declaration in the operator's list, and no part of an id", () => {
  expect(isMarkedClosed("a1, b2,c3", "b2")).toBe(true);
  expect(isMarkedClosed("a1", "a")).toBe(false);
  expect(isMarkedClosed(undefined, "a1")).toBe(false);
});

describe("isRefunded", () => {
  const row = { customerId: "cus_1", declaredAt: DECLARED_AT };
  const refund = {
    customerId: "cus_1",
    status: "succeeded",
    createdAt: day("03"),
  };
  it.each([
    ["the customer's refund since", {}, true],
    ["one on its way", { status: "pending" }, true],
    ["one that failed", { status: "failed" }, false],
    ["one that was canceled", { status: "canceled" }, false],
    ["one before the withdrawal", { createdAt: new Date(0) }, false],
    ["somebody else's", { customerId: "cus_2" }, false],
    ["one with no customer", { customerId: null }, false],
  ])("%s", (_, change, expected) => {
    expect(isRefunded(row, [{ ...refund, ...change }])).toBe(expected);
  });

  it("knows nothing without a customer", () => {
    expect(
      isRefunded({ ...row, customerId: null }, [
        { ...refund, customerId: null },
      ]),
    ).toBe(false);
  });
});
