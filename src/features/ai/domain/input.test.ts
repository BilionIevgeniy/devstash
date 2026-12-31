import { describe, expect, it } from "vitest";

import { isCutForModel } from "@/features/ai/domain/input";

describe("isCutForModel", () => {
  it("says a text at the limit is whole", () => {
    expect(isCutForModel("a".repeat(8_000), 8_000)).toBe(false);
  });

  it("says a text past the limit is cut", () => {
    expect(isCutForModel("a".repeat(8_001), 8_000)).toBe(true);
  });

  it("agrees with truncateText when the limit splits a character", () => {
    // Five units: "abcd" and the two halves of "😀" at the limit of 5.
    expect(isCutForModel("abcd😀", 5)).toBe(true);
    expect(isCutForModel("abcd😀", 6)).toBe(false);
  });
});
