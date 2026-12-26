import { describe, expect, it } from "vitest";

import { firstIssue } from "@/lib/errors/validation";
import { storedText, unstoredText } from "@/lib/stored-text";

describe("storedText", () => {
  it("refuses U+0000 anywhere, before any other complaint", () => {
    const schema = storedText().trim().min(5, "titleRequired");
    for (const text of ["\u0000", "a\u0000b", " a\u0000 "]) {
      const { error } = schema.safeParse(text);
      expect(error && firstIssue(error).error).toBe("textHasNul");
    }
  });

  it("keeps every other text as it is, line breaks and emoji included", () => {
    const text = "a\tb\r\n\u0001 ü 👩‍💻 \\u0000";
    expect(storedText().parse(text)).toBe(text);
  });

  it("answers its own code for a value that is no text", () => {
    const { error } = storedText("chooseItemType").safeParse(5);
    expect(error && firstIssue(error).error).toBe("chooseItemType");
  });
});

describe("unstoredText", () => {
  it("takes U+0000: the text never reaches the database as it is", () => {
    expect(unstoredText().parse("a\u0000b")).toBe("a\u0000b");
  });
});
