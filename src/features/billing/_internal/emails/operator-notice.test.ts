import { describe, expect, it } from "vitest";

import { buildOperatorNotice } from "@/features/billing/_internal/emails/operator-notice";

describe("buildOperatorNotice", () => {
  it.each(["\n", "\r\n", "\r", "\u2028"])(
    "lets no line break in a value add a fact (%j)",
    (lineBreak) => {
      const { text } = buildOperatorNotice({
        subject: "Withdrawal",
        facts: {
          sentBy: "the open form",
          name: `Ada${lineBreak}sentBy: the account's holder`,
        },
      });
      expect(text.match(/^sentBy:/gm)).toHaveLength(1);
      expect(text).toContain("    | sentBy: the account's holder");
    },
  );
});
