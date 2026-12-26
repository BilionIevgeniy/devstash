import "server-only";

import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
} from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { ResponseUsage } from "openai/resources/responses/responses";
import { ZodError, type ZodType } from "zod";

import { sha256Hex } from "@/lib/hash";
import { logger } from "@/lib/observability/logger";
import {
  AiOutputError,
  failedResponseError,
  type AiOutputReason,
} from "@/lib/vendors/openai-errors";

export type AiEffort = "none" | "low";
export type AiVerbosity = "low" | "medium";

export interface StructuredRequest<T> {
  /** A short name for the logs, such as "auto-tags". */
  operation: string;
  model: string;
  instructions: string;
  input: string;
  schema: ZodType<T>;
  schemaName: string;
  effort: AiEffort;
  verbosity: AiVerbosity;
  maxOutputTokens: number;
  /** Per attempt. The client retries once; twice this bounds the whole call. */
  timeoutMs: number;
  userId: string;
}

export interface TextStreamRequest {
  /** A short name for the logs, such as "explain". */
  operation: string;
  model: string;
  instructions: string;
  input: string;
  effort: AiEffort;
  verbosity: AiVerbosity;
  maxOutputTokens: number;
  /**
   * Until the response headers only: OpenAI sends them at once, so this does
   * not bound the wait for text. Bound that with `signal`.
   */
  connectTimeoutMs: number;
  userId: string;
  /** Aborts the call: the caller's deadlines and the client going away. */
  signal: AbortSignal;
}

let client: OpenAI | undefined;

// Created on first use so a build never needs the key. The SDK's default
// timeout is 10 minutes, far past what a user waits or a function lives.
function getOpenAI(): OpenAI {
  if (client) return client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  client = new OpenAI({ apiKey, timeout: 30_000, maxRetries: 1 });
  return client;
}

function toOutputReason(reason: string | undefined): AiOutputReason {
  return reason === "max_output_tokens" || reason === "content_filter"
    ? reason
    : "other";
}

function logUsage(
  operation: string,
  model: string,
  usage: ResponseUsage | undefined,
) {
  if (!usage) return;
  logger.info(`AI usage: ${operation} ${model}`, {
    numbers: {
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      reasoningTokens: usage.output_tokens_details.reasoning_tokens,
    },
  });
}

// One deadline over every attempt and the waits between them: the SDK obeys a
// Retry-After of up to a minute, and the user's Save queues behind this call.
// The SDK does not say what the attempt before the wait answered, so a spend
// error with a long Retry-After reads as a timeout.
async function withinDeadline<T>(
  ms: number,
  call: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ms);
  try {
    return await call(deadline.signal);
  } catch (error) {
    if (deadline.signal.aborted && error instanceof APIUserAbortError) {
      throw new APIConnectionTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// store: false and safety_identifier are set here, so no caller can forget
// them: OpenAI keeps no response, and can trace abuse to one hashed user.
async function parseResponse<T>(request: StructuredRequest<T>) {
  try {
    return await withinDeadline(request.timeoutMs * 2, (signal) =>
      getOpenAI().responses.parse(
        {
          model: request.model,
          instructions: request.instructions,
          input: request.input,
          reasoning: { effort: request.effort },
          text: {
            format: zodTextFormat(request.schema, request.schemaName),
            verbosity: request.verbosity,
          },
          max_output_tokens: request.maxOutputTokens,
          store: false,
          safety_identifier: sha256Hex(request.userId),
        },
        { timeout: request.timeoutMs, signal },
      ),
    );
  } catch (error) {
    // The SDK parses the text with the schema, so a malformed answer throws
    // here, outside the SDK's own errors.
    if (error instanceof SyntaxError || error instanceof ZodError) {
      throw new AiOutputError("parse_failed", { cause: error });
    }
    // Node's fetch says "terminated" when the connection drops in the middle
    // of the body, and the SDK passes that on as it is.
    if (error instanceof TypeError && error.message === "terminated") {
      throw new APIConnectionError({ cause: error });
    }
    throw error;
  }
}

// One answer in the shape of the schema. Throws AiOutputError when the model
// gives nothing usable, and the SDK's errors when the call itself fails.
export async function generateStructured<T>(
  request: StructuredRequest<T>,
): Promise<T> {
  const response = await parseResponse(request);
  logUsage(request.operation, request.model, response.usage);

  if (response.status === "incomplete") {
    throw new AiOutputError(
      toOutputReason(response.incomplete_details?.reason),
    );
  }
  const refused = response.output.some(
    (item) =>
      item.type === "message" &&
      item.content.some((part) => part.type === "refusal"),
  );
  if (refused) throw new AiOutputError("refusal");

  const parsed = response.output_parsed;
  if (parsed === null) throw new AiOutputError("empty");
  return parsed;
}

// The same privacy settings as parseResponse, as a stream of events.
function openStream(request: TextStreamRequest) {
  return getOpenAI().responses.stream(
    {
      model: request.model,
      instructions: request.instructions,
      input: request.input,
      reasoning: { effort: request.effort },
      text: { verbosity: request.verbosity },
      max_output_tokens: request.maxOutputTokens,
      store: false,
      safety_identifier: sha256Hex(request.userId),
    },
    { signal: request.signal, timeout: request.connectTimeoutMs },
  );
}

// The answer's text as it is written. Only `response.completed` says it is
// whole: the SDK ends the loop without an error when the body just stops.
// Throws AiOutputError when the model stops short, refuses or writes nothing,
// the SDK's errors when the call fails, before the text or in the middle of
// it, and APIUserAbortError when `signal` aborts it.
export async function* streamText(
  request: TextStreamRequest,
): AsyncGenerator<string> {
  let wroteText = false;
  for await (const event of openStream(request)) {
    switch (event.type) {
      case "response.output_text.delta":
        wroteText = true;
        yield event.delta;
        break;
      case "response.refusal.delta":
        throw new AiOutputError("refusal");
      case "response.incomplete":
        logUsage(request.operation, request.model, event.response.usage);
        throw new AiOutputError(
          toOutputReason(event.response.incomplete_details?.reason),
        );
      case "response.failed":
        throw failedResponseError(event.response.error);
      case "response.completed":
        logUsage(request.operation, request.model, event.response.usage);
        if (!wroteText) throw new AiOutputError("empty");
        return;
    }
  }
  throw new AiOutputError("interrupted");
}
