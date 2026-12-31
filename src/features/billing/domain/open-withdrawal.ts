const DAY_MS = 24 * 60 * 60 * 1000;

/** § 357 (1) BGB: the days the operator has to refund a withdrawal. */
const REFUND_DAYS = 14;

/** The reminders of an open withdrawal, in days before and after it is due. */
const REMIND_FROM_DAYS = 7;
const REMIND_UNTIL_DAYS_LATE = 7;
const REMIND_EVERY_DAYS = 3;
/** Before the renewal of a contract nobody has touched yet. */
const RENEWAL_NOTICE_DAYS = 3;

export function refundDeadline(declaredAt: Date): Date {
  return new Date(declaredAt.getTime() + REFUND_DAYS * DAY_MS);
}

// A withdrawal that names a contract is followed until it is settled. One that
// met none, or a contract already over in Stripe, has nothing to follow: the
// operator has the notice.
export function isFollowed(row: {
  kind: string;
  effect: string | null;
  subscriptionId: string | null;
}): boolean {
  return (
    row.kind === "withdrawal" &&
    row.effect !== "none" &&
    row.subscriptionId !== null
  );
}

// Whole days in UTC, so a cron that starts some minutes earlier than yesterday
// still counts a day.
function dayNumber(date: Date): number {
  return Math.floor(date.getTime() / DAY_MS);
}

/** Days until the refund is due; negative once it is late. */
export function daysLeft(settleBy: Date, now: Date): number {
  return dayNumber(settleBy) - dayNumber(now);
}

/** The oldest due date that is still reminded of. */
export function reminderCutoff(now: Date): Date {
  return new Date((dayNumber(now) - REMIND_UNTIL_DAYS_LATE) * DAY_MS);
}

export interface OpenWithdrawalDates {
  settleBy: Date;
  remindedAt: Date | null;
  effect: string | null;
  periodEnd: Date | null;
}

// The first reminder comes a week before the refund is due, or before the term
// renews when nobody has stopped it, whichever is earlier.
function firstReminderDay(row: OpenWithdrawalDates): number {
  const beforeDue = dayNumber(row.settleBy) - REMIND_FROM_DAYS;
  if (row.effect !== "untouched" || !row.periodEnd) return beforeDue;
  return Math.min(beforeDue, dayNumber(row.periodEnd) - RENEWAL_NOTICE_DAYS);
}

// Every third day, and always on the last one.
export function isReminderDue(row: OpenWithdrawalDates, now: Date): boolean {
  const today = dayNumber(now);
  if (today < firstReminderDay(row) || row.settleBy < reminderCutoff(now)) {
    return false;
  }
  if (!row.remindedAt) return true;
  const since = today - dayNumber(row.remindedAt);
  return (
    since >= REMIND_EVERY_DAYS ||
    (since > 0 && daysLeft(row.settleBy, now) === 0)
  );
}

export interface RefundFact {
  customerId: string | null;
  status: string | null;
  createdAt: Date;
}

// A refund counts by its customer and its time. One that failed or was canceled
// gave nothing back; a pending one is on its way, and is taken as made.
export function isRefunded(
  row: { customerId: string | null; declaredAt: Date },
  refunds: RefundFact[],
): boolean {
  return (
    row.customerId !== null &&
    refunds.some(
      ({ customerId, status, createdAt }) =>
        customerId === row.customerId &&
        createdAt >= row.declaredAt &&
        (status === "succeeded" || status === "pending"),
    )
  );
}
