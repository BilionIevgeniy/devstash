import { getSignedInUserId } from "@/features/auth/nextauth/session";
import { getRetryAfterSeconds } from "@/lib/http/retry-after";
import { parseSearchParams } from "@/features/search/schemas";
import { searchPalette } from "@/features/search/services/search";
import { fail } from "@/lib/errors/action-result";
import { jsonError, jsonOk } from "@/lib/http/api-response";
import { refuseCrossSite } from "@/lib/http/same-origin-json";
import { logger } from "@/lib/observability/logger";
import { RateLimitUnavailableError } from "@/lib/vendors/rate-limit";

// Not a standard status: the client closed the request and reads no answer.
const CLIENT_CLOSED_REQUEST = 499;

// The command palette's search (ADR 0018): a route, not a Server Action, since
// actions run one at a time and typing needs the latest request to win.
// Answers 401 instead of redirecting to sign-in: the palette calls this with
// fetch and expects JSON back. The request's signal goes down, so a search the
// palette abandoned stops reading. It spends the limit per user, so a foreign
// page is refused first (ADR 0041).
export async function GET(request: Request) {
  const refused = refuseCrossSite(request);
  if (refused) return refused;

  const userId = await getSignedInUserId();
  if (!userId) return jsonError(fail("unauthorized"), 401);

  const params = parseSearchParams(new URL(request.url).searchParams);
  if (!params.success) return jsonError(fail("invalidSearch"), 400);

  try {
    const result = await searchPalette(userId, params.data, request.signal);
    if (result.status === "rate-limited") {
      const retryAfter = getRetryAfterSeconds(result.reset, Date.now());
      return jsonError(fail("tooManySearches"), 429, {
        "Retry-After": String(retryAfter),
      });
    }
    return jsonOk(result.results);
  } catch (error) {
    if (request.signal.aborted)
      return jsonError(fail("cancelled"), CLIENT_CLOSED_REQUEST);
    if (error instanceof RateLimitUnavailableError) {
      return jsonError(fail("searchUnavailable"), 503);
    }
    await logger.error("Search failed", { error, userId });
    return jsonError(fail("serverError"), 500);
  }
}
