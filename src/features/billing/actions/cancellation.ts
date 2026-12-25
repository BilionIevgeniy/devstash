"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { getLocale } from "next-intl/server";

import { getSessionUser } from "@/features/auth/nextauth/session";
import {
  cancellationDeclarationSchema,
  ownCancellationSchema,
} from "@/features/billing/schemas";
import { cancelOwnSubscription } from "@/features/billing/services/cancellation";
import {
  acceptCancellationDeclaration,
  processCancellationDeclaration,
} from "@/features/billing/services/cancellation-declaration";
import { isLocale, DEFAULT_LOCALE } from "@/i18n/config";
import { fail, ok, type ActionResult } from "@/lib/errors/action-result";
import { firstIssue } from "@/lib/errors/validation";
import { getClientIp } from "@/lib/http/client-ip";
import { logger } from "@/lib/observability/logger";

export type DeclarationResult = ActionResult<{ declaredAt: string }>;

async function requestLocale() {
  const locale = await getLocale();
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}

// § 312k BGB, signed in: the contract is the session's, cancelled at once.
export async function cancelOwnContract(
  input: unknown,
): Promise<DeclarationResult> {
  const parsed = ownCancellationSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  // Outside the try: a signed-out caller is redirected by a thrown error.
  const user = await getSessionUser();

  try {
    const result = await cancelOwnSubscription(
      user.id,
      parsed.data,
      await requestLocale(),
      new Date(),
    );
    if (result.success) refresh();
    return result;
  } catch (error) {
    await logger.error("Cancelling a subscription failed", {
      error,
      userId: user.id,
    });
    return fail("generic");
  }
}

// § 312k BGB, signed out: the submission is the declaration. It is stored before
// the answer, the same way for every address, and worked on in after(), the one
// entry point with a second call (ADR 0032): the timing says nothing about an
// account, and what a lost instance leaves open the daily cron finishes
// (ADR 0040).
export async function declareCancellation(
  input: unknown,
): Promise<DeclarationResult> {
  const parsed = cancellationDeclarationSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  try {
    const now = new Date();
    const accepted = await acceptCancellationDeclaration(
      parsed.data,
      getClientIp(await headers()),
      await requestLocale(),
      now,
    );
    if (!accepted.success) return accepted;

    after(() => processCancellationDeclaration(accepted.data.id, new Date()));
    return ok({ declaredAt: now.toISOString() });
  } catch (error) {
    await logger.error("Accepting a cancellation declaration failed", {
      error,
    });
    return fail("generic");
  }
}
