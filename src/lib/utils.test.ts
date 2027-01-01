import { describe, expect, it } from "vitest";
import {
  compareNames,
  firstCodePoint,
  getInitials,
  storedForms,
  truncateText,
} from "@/lib/utils";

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

  it("never cuts a surrogate pair in half", () => {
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

describe("truncateText", () => {
  it("keeps a text at the limit as it is", () => {
    expect(truncateText("abcde", 5)).toBe("abcde");
  });

  it("cuts a text past the limit", () => {
    expect(truncateText("abcdef", 5)).toBe("abcde");
  });

  it("does not split a character outside the basic plane", () => {
    // "😀" is two UTF-16 units; the limit falls between them.
    expect(truncateText("abcd😀", 5)).toBe("abcd");
  });
});

describe("truncateText at its edges", () => {
  it("leaves a text of exactly the limit alone", () => {
    expect(truncateText("abcd", 4)).toBe("abcd");
    expect(truncateText("abcde", 4)).toBe("abcd");
  });

  it.each(["\ud800\udc00", "\udbff\udfff"])(
    "does not cut the pair %j in half",
    (pair) => {
      expect(truncateText(`ab${pair}`, 3)).toBe("ab");
    },
  );

  it.each(["\ud7ff", "\udc00"])(
    "cuts after %j, which opens no pair",
    (char) => {
      expect(truncateText(`ab${char}c`, 3)).toBe(`ab${char}`);
    },
  );
});

describe("firstCodePoint", () => {
  it("is a whole code point, or nothing", () => {
    expect(firstCodePoint("ada@devstash.io")).toBe("a");
    expect(firstCodePoint("😀@devstash.io")).toBe("😀");
    expect(firstCodePoint("")).toBe("");
  });

  // What it does not promise: a visible character can be several code points.
  it("can be less than a person sees as one character", () => {
    expect(firstCodePoint("👩‍💻 Ada")).toBe("👩");
    expect(firstCodePoint("🇩🇪 Max")).toBe("🇩");
  });
});

describe("storedForms", () => {
  it("adds the form with the accent apart, once", () => {
    expect(storedForms(["Caf\u00e9", "api"])).toEqual([
      "Caf\u00e9",
      "Cafe\u0301",
      "api",
    ]);
  });
});
