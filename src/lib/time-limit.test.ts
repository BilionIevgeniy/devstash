import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TimeLimitError, withTimeLimit } from "@/lib/time-limit";

describe("withTimeLimit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("gives the answer that comes in time, and leaves no timer", async () => {
    await expect(withTimeLimit(Promise.resolve("up"), 100)).resolves.toBe("up");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects once the time is over, not before", async () => {
    const settled = vi.fn();
    const waiting = withTimeLimit(new Promise(() => {}), 100).catch(settled);
    await vi.advanceTimersByTimeAsync(99);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await waiting;
    expect(settled).toHaveBeenCalledWith(expect.any(TimeLimitError));
  });

  it("passes the failure of the work on", async () => {
    const failure = new Error("refused");
    await expect(withTimeLimit(Promise.reject(failure), 100)).rejects.toBe(
      failure,
    );
  });
});
