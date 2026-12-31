import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryRaw, getLastDailyRun, isRateLimitConfigured } = vi.hoisted(() => ({
  isRateLimitConfigured: vi.fn(),
  queryRaw: vi.fn(),
  getLastDailyRun: vi.fn(),
}));
vi.mock("@/lib/postgres/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));
vi.mock("@/lib/vendors/rate-limit", () => ({ isRateLimitConfigured }));
vi.mock("@/lib/http/daily-run", () => ({ getLastDailyRun }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(async () => {}) },
}));

const RUN = "2026-12-31T03:20:00.000Z";

// The kept answer and the counters live in the modules: a fresh pair per test.
async function load() {
  vi.resetModules();
  const { GET } = await import("@/app/api/health/route");
  return (ip = "203.0.113.7") =>
    GET(
      new Request("https://devstash.test/api/health", {
        headers: { "x-forwarded-for": ip },
      }),
    );
}

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: Date.parse("2026-12-31T05:17:00Z") });
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc123");
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    getLastDailyRun.mockResolvedValue({ at: RUN });
    isRateLimitConfigured.mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("names the commit, the database and the daily run, and is never kept by a cache", async () => {
    const response = await (await load())();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    await expect(response.json()).resolves.toEqual({
      version: "abc123",
      database: "ok",
      rateLimit: "ok",
      dailyRunAt: RUN,
    });
  });

  it("answers 503 when the database refuses", async () => {
    queryRaw.mockRejectedValue(new Error("ECONNREFUSED"));
    const response = await (await load())();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ database: "down" });
  });

  it("answers 503 when the database stays silent", async () => {
    queryRaw.mockReturnValue(new Promise(() => {}));
    const answer = (await load())();
    await vi.advanceTimersByTimeAsync(5_000);

    expect((await answer).status).toBe(503);
  });

  it("answers 503 when nobody could sign in: Upstash silent, or its key missing", async () => {
    getLastDailyRun.mockResolvedValueOnce(null);
    const silent = await (await load())();
    expect(silent.status).toBe(503);
    await expect(silent.json()).resolves.toMatchObject({
      database: "ok",
      rateLimit: "down",
    });

    isRateLimitConfigured.mockReturnValue(false);
    expect((await (await load())()).status).toBe(503);
  });

  it("is well with a daily run that never came: that is the smoke's to say", async () => {
    getLastDailyRun.mockResolvedValue({ at: null });
    expect((await (await load())()).status).toBe(200);
  });

  it("asks the vendors once in ten seconds, however many ask", async () => {
    const ask = await load();
    await Promise.all([ask("203.0.113.1"), ask("203.0.113.2")]);
    await vi.advanceTimersByTimeAsync(9_999);
    await ask("203.0.113.3");
    expect(queryRaw).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await ask("203.0.113.4");
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(getLastDailyRun).toHaveBeenCalledTimes(1);
  });

  it("keeps the time of the daily run for ten minutes, but not a missing one", async () => {
    getLastDailyRun.mockResolvedValueOnce({ at: null });
    const ask = await load();
    await ask();
    await vi.advanceTimersByTimeAsync(10_000);
    await expect((await ask()).json()).resolves.toMatchObject({
      dailyRunAt: RUN,
    });

    await vi.advanceTimersByTimeAsync(10 * 60_000 - 1);
    await ask();
    expect(getLastDailyRun).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10_000);
    await ask();
    expect(getLastDailyRun).toHaveBeenCalledTimes(3);
  });

  it("refuses the 31st request of one address in a minute", async () => {
    const ask = await load();
    for (let i = 0; i < 30; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
    expect((await ask("203.0.113.8")).status).toBe(200);
  });
});
