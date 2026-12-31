import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  deleteExpiredTokens,
  finishDeclarations,
  reconcileSubscriptions,
  recordDailyRun,
} = vi.hoisted(() => ({
  recordDailyRun: vi.fn(async () => {}),
  deleteExpiredTokens: vi.fn(),
  finishDeclarations: vi.fn(),
  reconcileSubscriptions: vi.fn(),
}));
vi.mock("@/features/auth/services/retention", () => ({ deleteExpiredTokens }));
vi.mock("@/features/account/services/retention", () => ({
  purgeStaleRegistrations: vi.fn(async () => ({
    counts: { deleted: 0, skipped: 0, failed: 0 },
    stoppedEarly: false,
  })),
}));
vi.mock("@/features/items/services/upload-sweep", () => ({
  sweepUnclaimedUploads: vi.fn(async () => ({
    counts: { scanned: 0, deleted: 0 },
    stoppedEarly: false,
  })),
}));
vi.mock("@/features/billing/services/cancellation-declaration", () => ({
  finishDeclarations,
}));
vi.mock("@/features/billing/services/reconciliation", () => ({
  reconcileSubscriptions,
}));
vi.mock("@/lib/http/daily-run", () => ({ recordDailyRun }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(async () => {}) },
}));

import { GET, maxDuration } from "@/app/api/cron/daily/route";
import { DECLARATION_LEASE_MS } from "@/features/billing/domain/declaration";

const SECRET = "a-cron-secret-of-32-characters-x";

function call(authorization?: string) {
  return GET(
    new Request("https://devstash.test/api/cron/daily", {
      headers: authorization ? { authorization } : {},
    }),
  );
}

describe("GET /api/cron/daily", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("CRON_SECRET", SECRET);
    deleteExpiredTokens.mockResolvedValue({ deleted: 3 });
    finishDeclarations.mockResolvedValue({
      counts: { finished: 1 },
      stoppedEarly: false,
    });
    reconcileSubscriptions.mockResolvedValue({
      counts: { checked: 1, corrected: 0, missingRow: 0 },
      stoppedEarly: false,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses a call without the secret or with another one, and runs nothing", async () => {
    for (const response of [await call(), await call("Bearer wrong")]) {
      expect(response.status).toBe(401);
    }
    expect(deleteExpiredTokens).not.toHaveBeenCalled();
  });

  it("refuses even the right header while the secret is not configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("runs the jobs and answers with their counts", async () => {
    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: {
        "expired-tokens": { counts: { deleted: 3 }, stoppedEarly: false },
        "stripe-reconciliation": {
          counts: { checked: 1, corrected: 0, missingRow: 0 },
          stoppedEarly: false,
        },
      },
    });
  });

  it("plans 45 seconds in all, 15 below its maxDuration", async () => {
    await call(`Bearer ${SECRET}`);

    const [{ now, deadline }] = reconcileSubscriptions.mock.calls[0];
    expect(deadline - now.getTime()).toBe(45_000);
    expect(maxDuration).toBe(60);
  });

  it("keeps the lease of a declaration longer than its workers live", async () => {
    const pageSeconds = await Promise.all(
      ["vertraege-kuendigen", "vertrag-widerrufen"].map(async (page) => {
        const source = await readFile(
          `src/app/(marketing)/(en)/${page}/page.tsx`,
          "utf8",
        );
        return Number(/maxDuration = (\d+);/.exec(source)?.[1]);
      }),
    );

    for (const seconds of [maxDuration, ...pageSeconds]) {
      expect(DECLARATION_LEASE_MS).toBeGreaterThan(seconds * 1000);
    }
  });

  it("answers 500 when a job failed, so the run shows as failed", async () => {
    deleteExpiredTokens.mockRejectedValue(new Error("database down"));

    const response = await call(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(recordDailyRun).not.toHaveBeenCalled();
  });

  it("leaves the time of a run whose jobs all came to their end", async () => {
    await call("Bearer wrong");
    expect(recordDailyRun).not.toHaveBeenCalled();

    await call(`Bearer ${SECRET}`);
    expect(recordDailyRun).toHaveBeenCalledExactlyOnceWith(expect.any(Date));
  });
});
