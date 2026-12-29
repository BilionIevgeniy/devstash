import { getLocale } from "next-intl/server";
import { after } from "next/server";

import { REGISTER_BY_IP } from "@/features/auth/domain/rate-limits";
import {
  getRetryAfterSeconds,
  tooManyAttemptsParams,
} from "@/lib/http/retry-after";
import { registerSchema } from "@/features/auth/schemas";
import { registerAccount } from "@/features/auth/services/registration";
import { fail } from "@/lib/errors/action-result";
import { jsonError, jsonOk } from "@/lib/http/api-response";
import { getAppOrigin } from "@/lib/http/app-url";
import { getClientIp } from "@/lib/http/client-ip";
import { refuseCrossSiteJson } from "@/lib/http/same-origin-json";
import { logger } from "@/lib/observability/logger";
import { consumeIpRateLimit } from "@/lib/vendors/rate-limit";
import { firstIssue } from "@/lib/errors/validation";

// New and already registered addresses get this same response, so the route
// cannot be used to find out who has an account.
function accepted() {
  return jsonOk(null, { status: 201 });
}

export async function POST(request: Request) {
  const refused = refuseCrossSiteJson(request);
  if (refused) return refused;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(fail("invalidRequest"), 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstIssue(parsed.error), 400);
  }
  const { name, email, password } = parsed.data;

  try {
    const ip = getClientIp(request.headers);
    const limit = await consumeIpRateLimit(REGISTER_BY_IP, ip);
    if (!limit.success) {
      const now = Date.now();
      return jsonError(
        fail("tooManyAttempts", tooManyAttemptsParams(limit.reset, now)),
        429,
        {
          "Retry-After": String(getRetryAfterSeconds(limit.reset, now)),
        },
      );
    }

    await registerAccount(
      { name, email, password },
      getAppOrigin(),
      ip,
      await getLocale(),
      after,
    );
    return accepted();
  } catch (error) {
    await logger.error("Registration failed", { error });
    return jsonError(fail("serverError"), 500);
  }
}
