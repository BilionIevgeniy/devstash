import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { set, get, error } = vi.hoisted(() => ({
  set: vi.fn(),
  get: vi.fn(),
  error: vi.fn(async () => {}),
}));
vi.mock("@/lib/vendors/redis", () => ({ getRedis: () => ({ set, get }) }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error } }));

import { getLastDailyRun, recordDailyRun } from "@/lib/http/daily-run";

const NOW = new Date("2026-12-31T03:20:00.000Z");

describe("the record of the daily run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("keeps a run on a preview apart from production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    await recordDailyRun(NOW);
    vi.stubEnv("VERCEL_ENV", "preview");
    await recordDailyRun(NOW);
    expect(set.mock.calls.map(([key]) => key)).toEqual([
      "cron:daily:last:production",
      "cron:daily:last:preview",
    ]);
    expect(set.mock.calls[0][1]).toBe(NOW.toISOString());

    await getLastDailyRun();
    expect(get).toHaveBeenCalledWith("cron:daily:last:preview");
  });

  it("does not fail the run or the check when Upstash is down or silent", async () => {
    set.mockRejectedValueOnce(new Error("down"));
    await expect(recordDailyRun(NOW)).resolves.toBeUndefined();

    get.mockReturnValueOnce(new Promise(() => {}));
    const reading = getLastDailyRun();
    await vi.advanceTimersByTimeAsync(3_000);
    await expect(reading).resolves.toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
  });
});
