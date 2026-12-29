import type { ZodType } from "zod";

import type { TextStreamStart } from "@/features/ai/services/text-stream";
import { getSignedInUserId } from "@/features/auth/nextauth/session";
import { fail } from "@/lib/errors/action-result";
import { jsonError, NO_STORE } from "@/lib/http/api-response";
import { refuseCrossSiteJson } from "@/lib/http/same-origin-json";
import { logger } from "@/lib/observability/logger";
import { firstIssue } from "@/lib/errors/validation";

type StartStream<T> = (
  userId: string,
  input: T,
  signal: AbortSignal,
) => Promise<TextStreamStart>;

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function toResponse(result: TextStreamStart): Response {
  if (result.status === "aborted") {
    return new Response(null, { status: 204, headers: NO_STORE });
  }
  if (result.status === "refused") {
    const { refusal } = result;
    if (refusal.reason === "not-pro") return jsonError(refusal.failure, 403);
    return jsonError(refusal.failure, 429, {
      "Retry-After": String(refusal.retryAfterSeconds),
    });
  }
  if (result.status === "failed") return jsonError(result.failure, 503);
  return new Response(result.stream, {
    headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}

// The body of every streaming AI route. Every refusal is answered as JSON
// before the stream opens: once the text starts, the status is sent and can
// no longer change. request.signal goes to OpenAI, so closing the drawer
// stops the answer and its billing; a client gone away gets an empty 204. A
// foreign page is refused first: SameSite=Lax alone lets a form of a sibling
// origin arrive signed in and spend the quota (ADR 0041).
export async function streamAiAnswer<T>(
  request: Request,
  schema: ZodType<T>,
  start: StartStream<T>,
  label: string,
): Promise<Response> {
  const refused = refuseCrossSiteJson(request);
  if (refused) return refused;

  const userId = await getSignedInUserId();
  if (!userId) return jsonError(fail("aiSignedOut"), 401);

  const parsed = schema.safeParse(await readBody(request));
  if (!parsed.success) {
    return jsonError(firstIssue(parsed.error, "invalidRequest"), 400);
  }

  try {
    return toResponse(await start(userId, parsed.data, request.signal));
  } catch (error) {
    await logger.error(`${label} failed`, { error, userId });
    return jsonError(fail("serverError"), 500);
  }
}
