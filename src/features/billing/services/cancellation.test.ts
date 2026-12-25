import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUserProfile: vi.fn(),
  getContractSnapshot: vi.fn(),
  syncSubscription: vi.fn(),
  updateSubscription: vi.fn(),
  sendEmail: vi.fn(),
  consumeRateLimit: vi.fn(),
  consumeIpRateLimit: vi.fn(),
  isRateLimitConfigured: vi.fn(),
}));

const { Unavailable } = vi.hoisted(() => ({
  Unavailable: class Unavailable extends Error {},
}));

vi.mock("@/features/auth/queries", () => ({
  getUserProfile: mocks.getUserProfile,
}));
vi.mock("@/features/billing/_internal/queries", () => ({
  getContractSnapshot: mocks.getContractSnapshot,
}));
vi.mock("@/features/billing/_internal/services/subscription-sync", () => ({
  syncSubscription: mocks.syncSubscription,
}));
vi.mock("@/lib/vendors/stripe", () => ({
  getStripe: () => ({ subscriptions: { update: mocks.updateSubscription } }),
}));
vi.mock("@/lib/vendors/email", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/vendors/rate-limit", () => ({
  consumeRateLimit: mocks.consumeRateLimit,
  consumeIpRateLimit: mocks.consumeIpRateLimit,
  isRateLimitConfigured: mocks.isRateLimitConfigured,
  RateLimitUnavailableError: Unavailable,
}));
vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

import { cancelOwnSubscription } from "@/features/billing/services/cancellation";
import { checkCancellationLimit } from "@/features/billing/services/cancellation-limits";
import { OPERATOR } from "@/lib/legal/operator";

const NOW = new Date("2026-11-18T10:00:00.000Z");
const LIVE = {
  status: "active",
  cancelAtPeriodEnd: false,
  currentPeriodEnd: new Date("2026-12-18T00:00:00.000Z"),
  stripeCustomerId: "cus_1",
  stripeSubscriptionId: "sub_1",
  withdrawalWaiverAt: null,
};
const ENDING = { ...LIVE, cancelAtPeriodEnd: true };
const ALLOWED = { success: true, remaining: 1, reset: 0 };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUserProfile.mockResolvedValue({ email: "ada@example.com" });
  // Running before the cancellation, ending after it.
  mocks.getContractSnapshot
    .mockResolvedValueOnce(LIVE)
    .mockResolvedValue(ENDING);
  mocks.isRateLimitConfigured.mockReturnValue(true);
  mocks.sendEmail.mockResolvedValue({ success: true, data: null, error: null });
  mocks.consumeRateLimit.mockResolvedValue(ALLOWED);
  mocks.consumeIpRateLimit.mockResolvedValue(ALLOWED);
});

describe("cancelOwnSubscription", () => {
  it("ends the subscription with its term, syncs it and confirms it", async () => {
    const result = await cancelOwnSubscription(
      "user-1",
      { kind: "ordinary" },
      "en",
      NOW,
    );

    expect(result).toEqual({
      success: true,
      error: null,
      data: { declaredAt: NOW.toISOString() },
    });
    expect(mocks.updateSubscription).toHaveBeenCalledWith(
      "sub_1",
      { cancel_at_period_end: true },
      { timeout: 5_000, maxNetworkRetries: 1 },
    );
    expect(mocks.syncSubscription).toHaveBeenCalledWith("cus_1", "sub_1", {
      request: { timeout: 5_000, maxNetworkRetries: 1 },
    });
    expect(mocks.sendEmail.mock.calls[0][0].to).toBe("ada@example.com");
    expect(mocks.sendEmail.mock.calls[0][0].text).toContain(
      "December 18, 2026",
    );
  });

  it("still confirms it when the sync after Stripe's answer fails", async () => {
    mocks.syncSubscription.mockRejectedValue(new Error("connection lost"));
    mocks.getContractSnapshot
      .mockReset()
      .mockResolvedValueOnce(LIVE)
      .mockRejectedValue(new Error("connection lost"));

    const result = await cancelOwnSubscription(
      "user-1",
      { kind: "ordinary" },
      "en",
      NOW,
    );

    expect(result.success).toBe(true);
    expect(mocks.sendEmail.mock.calls[0][0].text).toContain(
      "December 18, 2026",
    );
  });

  it("refuses when no subscription runs", async () => {
    mocks.getContractSnapshot.mockReset().mockResolvedValue(null);

    const result = await cancelOwnSubscription(
      "user-1",
      { kind: "ordinary" },
      "en",
      NOW,
    );

    expect(result.error).toBe("noLiveContract");
    expect(mocks.updateSubscription).not.toHaveBeenCalled();
  });

  it("does nothing more for a contract that already ends", async () => {
    mocks.getContractSnapshot.mockReset().mockResolvedValue(ENDING);

    const result = await cancelOwnSubscription(
      "user-1",
      { kind: "ordinary" },
      "en",
      NOW,
    );

    expect(result.success).toBe(true);
    expect(mocks.updateSubscription).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("tells the operator about good cause on a contract already ending", async () => {
    mocks.getContractSnapshot.mockReset().mockResolvedValue(ENDING);

    await cancelOwnSubscription(
      "user-1",
      { kind: "extraordinary", reason: "Moving abroad" },
      "en",
      NOW,
    );

    expect(mocks.updateSubscription).not.toHaveBeenCalled();
    expect(mocks.sendEmail.mock.calls.map(([email]) => email.to)).toEqual([
      OPERATOR.email,
      "ada@example.com",
    ]);
  });

  describe("for good cause, on a contract that already ends", () => {
    const declare = () =>
      cancelOwnSubscription(
        "user-1",
        { kind: "extraordinary", reason: "Moving abroad" },
        "en",
        NOW,
      );

    beforeEach(() => {
      mocks.getContractSnapshot.mockReset().mockResolvedValue(ENDING);
    });

    it("fails when the operator's notice, its only carrier, does not go out", async () => {
      mocks.sendEmail.mockResolvedValue({
        success: false,
        data: null,
        error: "emailSendFailed",
      });

      await expect(declare()).resolves.toMatchObject({
        success: false,
        error: "emailSendFailed",
      });
      expect(mocks.sendEmail).toHaveBeenCalledOnce();
    });

    it("is limited per user, and taken while the limiter is down", async () => {
      mocks.consumeRateLimit.mockResolvedValueOnce({
        success: false,
        remaining: 0,
        reset: NOW.getTime() + 5 * 60_000,
      });
      await expect(declare()).resolves.toMatchObject({
        error: "tooManyAttempts",
        params: { minutes: 5 },
      });
      expect(mocks.sendEmail).not.toHaveBeenCalled();

      mocks.consumeRateLimit.mockRejectedValueOnce(new Unavailable());
      await expect(declare()).resolves.toMatchObject({ success: true });
    });

    it("sends nothing for an ordinary one", async () => {
      await cancelOwnSubscription("user-1", { kind: "ordinary" }, "en", NOW);
      expect(mocks.sendEmail).not.toHaveBeenCalled();
    });
  });

  it("tells the operator about a cancellation for good cause", async () => {
    await cancelOwnSubscription(
      "user-1",
      { kind: "extraordinary", reason: "Moving abroad" },
      "en",
      NOW,
    );

    const notice = mocks.sendEmail.mock.calls[1][0];
    expect(notice.to).toBe(OPERATOR.email);
    expect(notice.text).toContain("Moving abroad");
  });
});

describe("checkCancellationLimit", () => {
  it("lets a declaration through within the limits", async () => {
    await expect(
      checkCancellationLimit("a@b.c", "203.0.113.1", NOW),
    ).resolves.toMatchObject({ success: true });
  });

  it("says when the requests came too often", async () => {
    mocks.consumeRateLimit.mockResolvedValue({
      success: false,
      remaining: 0,
      reset: NOW.getTime() + 5 * 60_000,
    });

    await expect(checkCancellationLimit("a@b.c", null, NOW)).resolves.toEqual({
      success: false,
      data: null,
      error: "tooManyAttempts",
      params: { minutes: 5 },
    });
  });

  it("fails loudly when the limiter is not configured", async () => {
    mocks.isRateLimitConfigured.mockReturnValue(false);

    await expect(checkCancellationLimit("a@b.c", null, NOW)).rejects.toThrow(
      "not configured",
    );
  });

  it("bounds the declarations in memory while the limiter is down", async () => {
    mocks.consumeIpRateLimit.mockRejectedValue(new Unavailable());
    const email = "outage@example.com";

    const answers = [];
    for (let i = 0; i < 4; i += 1) {
      answers.push((await checkCancellationLimit(email, null, NOW)).success);
    }

    expect(answers).toEqual([true, true, true, false]);
  });

  it("takes the declaration when the limiter is down", async () => {
    mocks.consumeIpRateLimit.mockRejectedValue(new Unavailable());

    await expect(
      checkCancellationLimit("a@b.c", null, NOW),
    ).resolves.toMatchObject({ success: true });
  });
});
