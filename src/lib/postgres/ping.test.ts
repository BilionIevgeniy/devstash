import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/postgres/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(async () => {}) },
}));

import { isDatabaseUp } from "@/lib/postgres/ping";

describe("isDatabaseUp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("holds one connection of a silent database, however often it is asked", async () => {
    const answer = Promise.withResolvers<unknown>();
    queryRaw.mockReturnValue(answer.promise);

    for (let i = 0; i < 11; i++) {
      const check = isDatabaseUp();
      await vi.advanceTimersByTimeAsync(5_000);
      await expect(check).resolves.toBe(false);
    }
    expect(queryRaw).toHaveBeenCalledTimes(1);

    // It answers again: the next check asks anew.
    answer.resolve([]);
    await vi.advanceTimersByTimeAsync(0);
    queryRaw.mockResolvedValue([]);
    await expect(isDatabaseUp()).resolves.toBe(true);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it("gives a query up that never settles, so a database that is back is seen", async () => {
    queryRaw.mockReturnValueOnce(new Promise(() => {}));
    const first = isDatabaseUp();
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(first).resolves.toBe(false);

    queryRaw.mockResolvedValue([]);
    await vi.advanceTimersByTimeAsync(55_000);

    await expect(isDatabaseUp()).resolves.toBe(true);
  });
});
