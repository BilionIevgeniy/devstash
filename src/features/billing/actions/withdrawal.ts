"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";

import { getSessionUser } from "@/features/auth/nextauth/session";
import type { DeclarationResult } from "@/features/billing/actions/cancellation";
import {
  ownWithdrawalSchema,
  withdrawalDeclarationSchema,
} from "@/features/billing/schemas";
import {
  acceptDeclaration,
  declareForOwnContract,
  processCancellationDeclaration,
} from "@/features/billing/services/cancellation-declaration";
import { fail, ok } from "@/lib/errors/action-result";
import { firstIssue } from "@/lib/errors/validation";
import { getClientIp } from "@/lib/http/client-ip";
import { requestLocale } from "@/lib/locale/request-locale";
import { logger } from "@/lib/observability/logger";

// § 356a BGB, signed in: the session names the account (ADR 0042).
export async function withdrawOwnContract(
  input: unknown,
): Promise<DeclarationResult> {
  const parsed = ownWithdrawalSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  // Outside the try: a signed-out caller is redirected by a thrown error.
  const user = await getSessionUser();

  try {
    const result = await declareForOwnContract(
      user.id,
      { kind: "withdrawal", name: parsed.data.name },
      await requestLocale(),
      new Date(),
    );
    if (result.success) refresh();
    return result;
  } catch (error) {
    await logger.error("Taking a withdrawal failed", {
      error,
      userId: user.id,
    });
    return fail("generic");
  }
}

// § 356a BGB, signed out: stored before the answer, the same way for every
// address, and worked on in after(), like a cancellation (ADR 0040).
export async function declareWithdrawal(
  input: unknown,
): Promise<DeclarationResult> {
  const parsed = withdrawalDeclarationSchema.safeParse(input);
  if (!parsed.success) return firstIssue(parsed.error);

  try {
    const now = new Date();
    const accepted = await acceptDeclaration(
      { ...parsed.data, kind: "withdrawal" },
      getClientIp(await headers()),
      await requestLocale(),
      now,
    );
    if (!accepted.success) return accepted;

    after(() => processCancellationDeclaration(accepted.data.id, new Date()));
    return ok({ declaredAt: now.toISOString() });
  } catch (error) {
    await logger.error("Accepting a withdrawal failed", { error });
    return fail("generic");
  }
}
