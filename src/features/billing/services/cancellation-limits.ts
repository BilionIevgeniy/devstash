import "server-only";

import {
  CANCEL_BY_EMAIL,
  CANCEL_BY_IP,
  CANCEL_BY_USER,
  WITHDRAW_BY_EMAIL,
  WITHDRAW_BY_USER,
  WITHDRAWAL_RECEIPT,
} from "@/features/billing/domain/cancellation";
import type { DeclarationKind } from "@/features/billing/domain/declaration";
import { fail, ok, type OperationResult } from "@/lib/errors/action-result";
import { tooManyAttemptsParams } from "@/lib/http/retry-after";
import { consumeLocalRateLimit } from "@/lib/http/local-rate-limit";
import {
  consumeIpRateLimit,
  consumeRateLimit,
  isRateLimitConfigured,
  RateLimitUnavailableError,
  type RateLimitPolicy,
} from "@/lib/vendors/rate-limit";

const OUTAGE_LIMIT_FAILED = fail("tooManyAttemptsNoTime");

// While Upstash is down the declaration is taken anyway, counted only in the
// memory of this instance.
function checkLocally(
  byEmail: RateLimitPolicy,
  sender: string,
  ip: string | null,
  now: Date,
) {
  const time = now.getTime();
  const allowed =
    (!ip || consumeLocalRateLimit(CANCEL_BY_IP, ip, time)) &&
    consumeLocalRateLimit(byEmail, sender, time);
  return allowed ? ok() : OUTAGE_LIMIT_FAILED;
}

// The limits of the signed-out forms. A refusal depends only on how often a
// request comes, so it may say so. When Upstash is down the declaration is
// taken anyway, bounded per instance: a consumer's cancellation must never be
// lost to an outage of ours (ADR 0032); consumeRateLimit has logged it. A
// missing setting is not an outage: it throws, so the form fails loudly.
export async function checkDeclarationLimit(
  { kind, email }: { kind: DeclarationKind; email: string },
  ip: string | null,
  now: Date,
): Promise<OperationResult> {
  // A withdrawal has a last day, so nobody else may use up its attempts.
  const isWithdrawal = kind === "withdrawal";
  const byEmail = isWithdrawal ? WITHDRAW_BY_EMAIL : CANCEL_BY_EMAIL;
  const sender = isWithdrawal ? `${ip ?? ""} ${email}` : email;
  if (!isRateLimitConfigured()) {
    throw new Error("Rate limiting is not configured");
  }
  try {
    for (const check of [
      () => consumeIpRateLimit(CANCEL_BY_IP, ip),
      () => consumeRateLimit(byEmail, sender),
    ]) {
      const result = await check();
      if (!result.success) {
        return fail(
          "tooManyAttempts",
          tooManyAttemptsParams(result.reset, now.getTime()),
        );
      }
    }
    return ok();
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      return checkLocally(byEmail, sender, ip, now);
    }
    throw error;
  }
}

// While Upstash is down the declaration is taken anyway, as the signed-out one.
export async function checkOwnDeclarationLimit(
  kind: DeclarationKind,
  userId: string,
  now: Date,
): Promise<OperationResult> {
  const policy = kind === "withdrawal" ? WITHDRAW_BY_USER : CANCEL_BY_USER;
  try {
    const { success, reset } = await consumeRateLimit(policy, userId);
    return success
      ? ok()
      : fail("tooManyAttempts", tooManyAttemptsParams(reset, now.getTime()));
  } catch (error) {
    if (!(error instanceof RateLimitUnavailableError)) throw error;
    return consumeLocalRateLimit(policy, userId, now.getTime())
      ? ok()
      : OUTAGE_LIMIT_FAILED;
  }
}

// Whether the holder gets one more acknowledgement of a withdrawal somebody
// else may have typed (WITHDRAWAL_RECEIPT). While Upstash is down they do: one
// email too many is better than none for a real withdrawal.
export async function isReceiptAllowed(userId: string): Promise<boolean> {
  try {
    return (await consumeRateLimit(WITHDRAWAL_RECEIPT, userId)).success;
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) return true;
    throw error;
  }
}
