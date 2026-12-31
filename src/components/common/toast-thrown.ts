import "client-only";

import { toast } from "sonner";

import type { PlainErrorCode } from "@/i18n/error-codes";
import type { ErrorText } from "@/i18n/error-text";
import { isOutdatedPageError } from "@/lib/errors/thrown-code";

// The toast for what a Server Action threw, after a redirect was let go on. A
// tab from before a deploy gets the one text that helps (`newVersion`), and it
// stays until it is closed: it asks for two things, and a repeat of the click
// only brings it again. An open dialog switches the pointer off outside itself,
// so the toast switches its own back on.
export function toastThrown(
  error: unknown,
  fallback: PlainErrorCode,
  errorText: ErrorText,
): void {
  if (isOutdatedPageError(error)) toastOutdatedPage(errorText);
  else toast.error(errorText(fallback));
}

/** For a caller whose own failure has words of its own. */
export function toastOutdatedPage(errorText: ErrorText): void {
  toast.error(errorText("newVersion"), {
    id: "new-version",
    duration: Infinity,
    closeButton: true,
    className: "pointer-events-auto",
  });
}
