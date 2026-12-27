import "server-only";

import { AI_FAILURE_CODES } from "@/features/ai/domain/messages";
import { fail, type Failure } from "@/lib/errors/action-result";
import { logger } from "@/lib/observability/logger";
import { aiErrorKind, isAiSpendError } from "@/lib/vendors/openai-errors";

// Logs a failed call. Spent credit is an outage for everyone, so it has its
// own words, whether it came before the text or in the middle of it. `message`
// names the call, never its content.
export async function logFailedCall(
  error: unknown,
  message: string,
): Promise<void> {
  await logger.error(
    isAiSpendError(error)
      ? "OpenAI credit or spend limit reached; AI is off for everyone until it is raised"
      : message,
    { error },
  );
}

// A failure of an OpenAI call that the user can act on, or wait out, is
// answered with its own code. Anything else (an Upstash outage, a bug) throws
// to the action. `operation` names the call in the log, never its content.
export async function failedCall(
  error: unknown,
  operation: string,
): Promise<Failure> {
  const kind = aiErrorKind(error);
  if (!kind) throw error;

  await logFailedCall(error, `${operation} failed`);
  return fail(AI_FAILURE_CODES[kind]);
}
