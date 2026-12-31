import { describe, expect, it } from "vitest";

import { toTagFields } from "@/features/items/_internal/queries/selects";

// The rows come in the order of their ids. The integration tests cannot show
// this: their database sorts names by en_US, the live one by C.UTF-8.
describe("toTagFields", () => {
  it("orders the names as a person reads them, the marked ones too", () => {
    const link = (name: string, aiGenerated: boolean) => ({
      aiGenerated,
      tag: { name },
    });

    expect(
      toTagFields([
        link("Zebra", true),
        link("apple", false),
        link("Äpfel", true),
        link("banana", true),
      ]),
    ).toEqual({
      tags: ["Äpfel", "apple", "banana", "Zebra"],
      aiTags: ["Äpfel", "banana", "Zebra"],
    });
  });
});
