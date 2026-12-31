import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryRaw, getLastDailyRun } = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  getLastDailyRun: vi.fn(),
}));
vi.mock("@/lib/postgres/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));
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
    getLastDailyRun.mockResolvedValue(RUN);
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

  it("asks the vendors once in ten seconds, however many ask", async () => {
    const ask = await load();
    await Promise.all([ask("203.0.113.1"), ask("203.0.113.2")]);
    await vi.advanceTimersByTimeAsync(9_999);
    await ask("203.0.113.3");
    expect(queryRaw).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await ask("203.0.113.4");
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(getLastDailyRun).toHaveBeenCalledTimes(2);
  });

  it("refuses the 31st request of one address in a minute", async () => {
    const ask = await load();
    for (let i = 0; i < 30; i++) expect((await ask()).status).toBe(200);
    expect((await ask()).status).toBe(429);
    expect((await ask("203.0.113.8")).status).toBe(200);
  });
});
