import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";
import { describe, expect, it } from "vitest";

import { thrownCode } from "@/lib/errors/thrown-code";

// The real error of Next.js, not a stand-in: the check must follow Next.
describe("thrownCode", () => {
  it("has words of its own for an action the server no longer knows", () => {
    const error = new UnrecognizedActionError("not found on the server");
    expect(thrownCode(error, "itemSaveFailed")).toBe("newVersion");
  });

  it("is the caller's own failure for anything else", () => {
    for (const error of [new TypeError("Failed to fetch"), "text", null]) {
      expect(thrownCode(error, "itemSaveFailed")).toBe("itemSaveFailed");
    }
  });
});
