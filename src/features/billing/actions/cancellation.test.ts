import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  accept: vi.fn(),
  process: vi.fn(),
  logError: vi.fn(async () => {}),
}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "de" }));
vi.mock("@/features/auth/nextauth/session", () => ({
  getSessionUser: vi.fn(),
}));
vi.mock("@/features/billing/services/cancellation", () => ({
  cancelOwnSubscription: vi.fn(),
}));
vi.mock("@/features/billing/services/cancellation-declaration", () => ({
  acceptCancellationDeclaration: mocks.accept,
  processCancellationDeclaration: mocks.process,
}));
vi.mock("@/lib/observability/logger", () => ({
  logger: { error: mocks.logError, warn: vi.fn(), info: vi.fn() },
}));

import { declareCancellation } from "@/features/billing/actions/cancellation";

const INPUT = { name: "Ada", email: "ada@example.com", kind: "ordinary" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.accept.mockResolvedValue({
    success: true,
    data: { id: "decl-1" },
    error: null,
  });
});

describe("declareCancellation", () => {
  it("answers once the declaration is stored and works on it afterwards", async () => {
    const result = await declareCancellation(INPUT);

    expect(result.success).toBe(true);
    expect(mocks.process).not.toHaveBeenCalled();

    mocks.after.mock.calls[0][0]();
    expect(mocks.process).toHaveBeenCalledWith("decl-1", expect.any(Date));
  });

  it("passes a refusal on and starts no work", async () => {
    const refusal = { success: false, data: null, error: "tooManyAttempts" };
    mocks.accept.mockResolvedValue(refusal);

    await expect(declareCancellation(INPUT)).resolves.toEqual(refusal);
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("shows no record when the declaration could not be stored", async () => {
    mocks.accept.mockRejectedValue(new Error("database down"));

    await expect(declareCancellation(INPUT)).resolves.toMatchObject({
      success: false,
      error: "generic",
    });
    expect(mocks.after).not.toHaveBeenCalled();
    expect(JSON.stringify(mocks.logError.mock.calls)).not.toContain(
      INPUT.email,
    );
  });
});
