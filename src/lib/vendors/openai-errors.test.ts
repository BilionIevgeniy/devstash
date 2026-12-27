import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  InternalServerError,
  OpenAIError,
  RateLimitError,
} from "openai";
import { describe, expect, it } from "vitest";

import { aiErrorKind, AiOutputError } from "@/lib/vendors/openai-errors";

function headers() {
  return new Headers();
}

describe("aiErrorKind", () => {
  it.each([
    ["credit_balance_exhausted"],
    ["project_spend_limit_exceeded"],
    ["organization_spend_limit_exceeded"],
  ])("takes the 429 %s for an outage only we can fix", (code) => {
    const error = new RateLimitError(429, { code }, "Limit", headers());

    expect(aiErrorKind(error)).toBe("unavailable");
  });

  it("takes an insufficient_quota type for an outage too", () => {
    const error = new RateLimitError(
      429,
      { type: "insufficient_quota" },
      "Quota",
      headers(),
    );

    expect(aiErrorKind(error)).toBe("unavailable");
  });

  it("takes a plain 429 for a busy service", () => {
    const error = new RateLimitError(429, {}, "Slow down", headers());

    expect(aiErrorKind(error)).toBe("busy");
  });

  it.each([
    ["a timeout", new APIConnectionTimeoutError(), "timeout"],
    [
      "a bad key",
      new AuthenticationError(401, {}, "Bad key", headers()),
      "unavailable",
    ],
    [
      "a server error",
      new InternalServerError(503, {}, "Down", headers()),
      "busy",
    ],
    ["a lost connection", new APIConnectionError({ message: "Reset" }), "busy"],
    ["a refusal", new AiOutputError("refusal"), "refused"],
    ["a filtered answer", new AiOutputError("content_filter"), "refused"],
    ["an answer cut short", new AiOutputError("max_output_tokens"), "failed"],
  ])("classifies %s", (_name, error, kind) => {
    expect(aiErrorKind(error)).toBe(kind);
  });

  // An `error` event of a stream has a code and no HTTP status.
  it.each([
    ["server_error", "busy"],
    ["insufficient_quota", "unavailable"],
    ["invalid_prompt", "refused"],
    ["bio_policy", "refused"],
    ["misalignment_policy_violation", "refused"],
    ["invalid_request_error", null],
  ])("reads an error event by its code %s", (code, kind) => {
    const error = new APIError(undefined, { code }, "x", undefined);

    expect(aiErrorKind(error)).toBe(kind);
  });

  it("takes a dropped stream for a busy service, and an abort for nothing", () => {
    expect(aiErrorKind(new OpenAIError("terminated"))).toBe("busy");
    expect(aiErrorKind(new APIUserAbortError())).toBeNull();
  });

  it("leaves a request OpenAI finds wrong to the caller, as our bug", () => {
    const error = new APIError(400, {}, "Bad request", headers());

    expect(aiErrorKind(error)).toBeNull();
  });

  it("knows nothing of other errors", () => {
    expect(aiErrorKind(new Error("Upstash is down"))).toBeNull();
  });
});
