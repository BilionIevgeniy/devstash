import { purgeStaleRegistrations } from "@/features/account/services/retention";
import { deleteExpiredTokens } from "@/features/auth/services/retention";
import { finishDeclarations } from "@/features/billing/services/cancellation-declaration";
import { reconcileSubscriptions } from "@/features/billing/services/reconciliation";
import { sweepUnclaimedUploads } from "@/features/items/services/upload-sweep";
import { fail } from "@/lib/errors/action-result";
import { jsonError, jsonOk } from "@/lib/http/api-response";
import { isCronRequest, runCronJobs, type CronJob } from "@/lib/http/cron";
import { recordDailyRun } from "@/lib/http/daily-run";

// The daily jobs of the data retention (ADR 0030), the § 312k declarations left
// open (ADR 0040) and the Stripe reconciliation (ADR 0033), called by Vercel
// Cron (vercel.json): one service per job, then the time of the run,
// which the check of the live site reads (ADR 0044). 60 s is the limit on Hobby
// without Fluid compute; the budgets add up to 45 s, the jobs stop paging at
// theirs, and what is left waits for the next day.
export const maxDuration = 60;

const JOBS: CronJob[] = [
  {
    name: "expired-tokens",
    budgetMs: 5_000,
    run: async ({ now }) => ({
      counts: await deleteExpiredTokens(now),
      stoppedEarly: false,
    }),
  },
  // Early, though not the cheapest: a declaration must not wait for a sweep
  // (ADR 0040). There are rows only after a lost instance or a failure.
  {
    name: "cancellation-declarations",
    budgetMs: 10_000,
    run: finishDeclarations,
  },
  {
    name: "unclaimed-uploads",
    budgetMs: 8_000,
    run: sweepUnclaimedUploads,
  },
  {
    name: "stale-registrations",
    budgetMs: 7_000,
    run: purgeStaleRegistrations,
  },
  // Last: one Stripe read per subscription, the most expensive (ADR 0033).
  {
    name: "stripe-reconciliation",
    budgetMs: 15_000,
    run: reconcileSubscriptions,
  },
];

export async function GET(request: Request) {
  if (
    !isCronRequest(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  ) {
    return jsonError(fail("unauthorized"), 401);
  }

  const { reports, failed } = await runCronJobs(JOBS, new Date());
  if (failed.length > 0) return jsonError(fail("serverError"), 500);
  await recordDailyRun(new Date());
  return jsonOk(reports);
}
