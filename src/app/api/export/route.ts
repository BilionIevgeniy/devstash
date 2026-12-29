import { getSignedInUserId } from "@/features/auth/nextauth/session";
import { getRetryAfterSeconds } from "@/lib/http/retry-after";
import { exportUserData } from "@/features/import-export/services/export";
import { fail } from "@/lib/errors/action-result";
import { jsonError, NO_STORE } from "@/lib/http/api-response";
import { refuseCrossSite } from "@/lib/http/same-origin-json";
import { logger } from "@/lib/observability/logger";
import { RateLimitUnavailableError } from "@/lib/vendors/rate-limit";

// The export file (ADR 0019), streamed page by page by the service. Answers
// 401 instead of redirecting: the settings page calls this with fetch. A link
// of a foreign page carries the Lax cookie and would spend the one export a
// minute, so it is refused first (ADR 0041).
export async function GET(request: Request) {
  const refused = refuseCrossSite(request);
  if (refused) return refused;

  const userId = await getSignedInUserId();
  if (!userId) return jsonError(fail("unauthorized"), 401);

  try {
    const result = await exportUserData(userId, new Date());
    if (result.status === "forbidden") {
      return jsonError(fail("exportProOnly"), 403);
    }
    if (result.status === "rate-limited") {
      const retryAfter = getRetryAfterSeconds(result.reset, Date.now());
      return jsonError(fail("exportRateLimited"), 429, {
        "Retry-After": String(retryAfter),
      });
    }
    return new Response(result.stream, {
      headers: {
        ...NO_STORE,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
      },
    });
  } catch (error) {
    if (error instanceof RateLimitUnavailableError) {
      return jsonError(fail("exportUnavailable"), 503);
    }
    await logger.error("Export failed", { error, userId });
    return jsonError(fail("serverError"), 500);
  }
}

// Next answers a HEAD with the GET when a route has none, and the GET counts an
// export against the rate limit before its stream starts: a link checker or a
// browser's HEAD would use up the user's next export for a body it never reads.
export function HEAD() {
  return new Response(null, {
    status: 405,
    headers: { ...NO_STORE, Allow: "GET" },
  });
}
