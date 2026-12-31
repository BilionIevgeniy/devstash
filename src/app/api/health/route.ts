import { fail } from "@/lib/errors/action-result";
import { jsonError, NO_STORE } from "@/lib/http/api-response";
import { getClientIp } from "@/lib/http/client-ip";
import { HEALTH_BY_IP, isWell, readHealth } from "@/lib/http/health";
import { consumeLocalRateLimit } from "@/lib/http/local-rate-limit";

// What scripts/post-deploy-smoke.ts asks the live site (ADR 0044): which commit
// answers, whether the database and the rate limiter do, and when the daily run last
// ended. A page
// cannot say it: the app streams its shell with a 200 before the first query
// fails. No session and nothing of a user. Like api/vitals it calls lib alone
// (the exception of rule 6 that ADR 0044 records). The answer is plain, not the
// envelope of ActionResult: the status says enough. Not for a
// monitor that asks every few minutes: each query keeps Neon from suspending. No gate
// against foreign pages (ADR 0041): a person opens it in the address bar, and
// readHealth asks once in ten seconds however many call.
export async function GET(request: Request): Promise<Response> {
  const now = Date.now();
  const ip = getClientIp(request.headers);
  if (ip && !consumeLocalRateLimit(HEALTH_BY_IP, ip, now)) {
    return jsonError(fail("tooManyAttemptsNoTime"), 429);
  }

  const health = await readHealth(now);
  return Response.json(health, {
    status: isWell(health) ? 200 : 503,
    headers: NO_STORE,
  });
}
