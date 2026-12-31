import { useEffect } from "react";

import { errorDigest } from "@/lib/errors/error-summary";
import { isOutdatedPageError } from "@/lib/errors/thrown-code";
import { logger } from "@/lib/observability/logger";

// For an error boundary. An error that Next.js got from the server carries a
// digest, and the server already reported it (`onRequestError`), so reporting
// it here would make two events of one error. What arrives without a digest
// was thrown in the browser: that one is reported, with a message the boundary
// wrote. A tab from before a deploy is no failure: "Try again" loads the page
// anew. Returns the digest, for the page to show as a reference.
export function useReportError(
  error: unknown,
  message: string,
): string | undefined {
  const digest = errorDigest(error);

  useEffect(() => {
    if (digest !== undefined || isOutdatedPageError(error)) return;
    void logger.error(message, { error });
  }, [error, digest, message]);

  return digest;
}
