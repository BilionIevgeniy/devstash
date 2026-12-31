import "client-only";

import { unstable_isUnrecognizedActionError } from "next/navigation";

import type { PlainErrorCode } from "@/i18n/error-codes";

// The code for what a Server Action threw in the browser, in a catch that has
// already let a redirect go on (`unstable_rethrow`, `isNavigationError`).
//
// A tab that stayed open over a deploy can call an action the server no longer
// knows: its ids change with the key of the build, which Next.js renews every
// 14 days, and when an action is moved or renamed. Trying again fails for ever,
// so that answer has words of its own (ADR 0044). Everything else is the
// caller's own failure.
export function thrownCode(
  error: unknown,
  fallback: PlainErrorCode,
): PlainErrorCode {
  return isOutdatedPageError(error) ? "newVersion" : fallback;
}

/** For a toast (`toastThrown`) and a caller whose own failure is no code. */
export function isOutdatedPageError(error: unknown): boolean {
  return unstable_isUnrecognizedActionError(error);
}
