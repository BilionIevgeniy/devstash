import { describe, expect, it, vi } from "vitest";

import { createPartLoader } from "@/components/common/lazy/part-loader";
import { logger } from "@/lib/observability/logger";

vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

describe("createPartLoader", () => {
  it("shares one request between everybody who asks, and keeps the part", async () => {
    const importPart = vi.fn(() => Promise.resolve("part"));
    const loader = createPartLoader("palette", importPart);
    expect(loader.getLoaded()).toBeNull();

    const parts = await Promise.all([loader.load(), loader.load()]);
    await loader.load();

    expect(parts).toEqual(["part", "part"]);
    expect(importPart).toHaveBeenCalledTimes(1);
    expect(loader.getLoaded()).toBe("part");
  });

  it("reports a failure by the part's name and forgets it, so the next load asks again", async () => {
    const importPart = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("Failed to fetch chunk"))
      .mockResolvedValueOnce("part");
    const loader = createPartLoader("palette", importPart);

    await expect(loader.load()).rejects.toThrow("Failed to fetch chunk");
    expect(logger.error).toHaveBeenCalledWith(
      "The lazy part palette did not load",
      { error: expect.any(Error) },
    );
    expect(loader.getLoaded()).toBeNull();
    await expect(loader.load()).resolves.toBe("part");
  });
});
