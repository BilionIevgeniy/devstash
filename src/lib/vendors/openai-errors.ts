import "server-only";

import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  InternalServerError,
  OpenAIError,
  PermissionDeniedError,
  RateLimitError,
} from "openai";
import type { ResponseError } from "openai/resources/responses/responses";

/** What a failed call means for the user; null when it means nothing specific. */
export type AiErrorKind =
  "busy" | "unavailable" | "timeout" | "refused" | "failed";

export type AiOutputReason =
  | "max_output_tokens"
  | "content_filter"
  | "refusal"
  | "empty"
  | "interrupted"
  | "parse_failed"
  | "other";

// The model answered, but with nothing usable: cut short, filtered, refused,
// or not in the requested shape.
export class AiOutputError extends Error {
  readonly reason: AiOutputReason;

  constructor(reason: AiOutputReason, options?: ErrorOptions) {
    super(`The model gave no usable output (${reason})`, options);
    this.name = "AiOutputError";
    this.reason = reason;
  }
}

// Codes that a retry cannot fix: only we can, by adding credit or raising the
// limit. OpenAI sends them with a 429.
const SPEND_ERROR_CODES = new Set([
  "insufficient_quota",
  "credit_balance_exhausted",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
]);

// Codes of an item that OpenAI's policies stop: trying again cannot help.
const POLICY_ERROR_CODES = new Set([
  "invalid_prompt",
  "bio_policy",
  "misalignment_policy_violation",
]);

// Codes of a request that is wrong in itself: our bug, as an HTTP 400 is.
const REQUEST_ERROR_CODES = new Set(["invalid_request_error"]);

// The error of a `response.failed` event, in the shape of the SDK's own for an
// `error` event, so both are read by their code.
export function failedResponseError(error: ResponseError | null): APIError {
  return new APIError(undefined, error ?? undefined, undefined, undefined);
}

function hasCode(error: APIError, codes: Set<string>): boolean {
  return codes.has(error.code ?? "") || codes.has(error.type ?? "");
}

// An SDK error with no HTTP answer behind it: an `error` event, a failed
// response, or a stream that dropped (a plain OpenAIError).
function isStreamError(error: unknown): error is OpenAIError {
  return (
    error instanceof OpenAIError &&
    !(error instanceof APIUserAbortError) &&
    !(error instanceof APIError && error.status !== undefined)
  );
}

export function isAiSpendError(error: unknown): boolean {
  return (
    error instanceof APIError &&
    (error instanceof RateLimitError || isStreamError(error)) &&
    hasCode(error, SPEND_ERROR_CODES)
  );
}

function streamErrorKind(error: OpenAIError): AiErrorKind | null {
  const isOurFault =
    error instanceof APIError && hasCode(error, REQUEST_ERROR_CODES);
  return isOurFault ? null : "busy";
}

// The order matters: a timeout is a connection error, a spend error a 429.
export function aiErrorKind(error: unknown): AiErrorKind | null {
  if (error instanceof AiOutputError) {
    return error.reason === "refusal" || error.reason === "content_filter"
      ? "refused"
      : "failed";
  }
  if (error instanceof APIConnectionTimeoutError) return "timeout";
  if (isAiSpendError(error)) return "unavailable";
  if (error instanceof APIError && hasCode(error, POLICY_ERROR_CODES)) {
    return "refused";
  }
  if (error instanceof RateLimitError) return "busy";
  if (
    error instanceof AuthenticationError ||
    error instanceof PermissionDeniedError
  ) {
    return "unavailable";
  }
  if (
    error instanceof InternalServerError ||
    error instanceof APIConnectionError
  ) {
    return "busy";
  }
  return isStreamError(error) ? streamErrorKind(error) : null;
}
