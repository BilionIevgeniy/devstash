import { describe, expect, it } from "vitest";
import { compareNames, getInitials } from "@/lib/utils";

describe("getInitials", () => {
  it("takes the first letter of the first two words, uppercased", () => {
    expect(getInitials("ada lovelace")).toBe("AL");
  });

  it("keeps only two letters for longer names", () => {
    expect(getInitials("Mary Jane Watson")).toBe("MJ");
  });

  it("returns one letter for a single word", () => {
    expect(getInitials("Ada")).toBe("A");
  });

  it("never cuts a character in half", () => {
    expect(getInitials("😀 Max")).toBe("😀M");
    expect(getInitials("Ada 🚀")).toBe("A🚀");
    expect(getInitials("😀 😀")).toBe("😀😀");
    expect(getInitials("𝒜da").isWellFormed()).toBe(true);
  });

  it("skips the empty parts of doubled blanks", () => {
    expect(getInitials("Ada  Lovelace")).toBe("AL");
    expect(getInitials("")).toBe("");
  });
});

// The order of the custom types, the /pinned groups and the favorite collections.
describe("compareNames", () => {
  it("goes by letter, not capitals first", () => {
    expect(["beta", "Alpha", "gamma"].toSorted(compareNames)).toEqual([
      "Alpha",
      "beta",
      "gamma",
    ]);
  });

  it("takes names that differ only in case as equal", () => {
    expect(compareNames("snippet", "Snippet")).toBe(0);
  });
});
