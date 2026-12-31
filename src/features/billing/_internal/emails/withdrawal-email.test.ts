import { describe, expect, it } from "vitest";

import { buildWithdrawalEmail } from "@/features/billing/_internal/emails/withdrawal-email";

const RECORD = {
  locale: "en" as const,
  name: "Ada Lovelace",
  declaredAt: new Date("2026-12-31T09:00:00Z"),
  renewal: "stopped" as const,
};

describe("buildWithdrawalEmail", () => {
  it("repeats the withdrawal with the date and time of its receipt", () => {
    const { text, html } = buildWithdrawalEmail(RECORD);
    for (const part of [text, html]) {
      expect(part).toContain("December 31, 2026 at 10:00 AM");
      expect(part).toContain("Contract: DevStash Pro");
      expect(part).toContain("Name: Ada Lovelace");
      expect(part).toContain("will not renew");
    }
  });

  it("does not repeat a stranger's name, and promises no end where none is", () => {
    const { text } = buildWithdrawalEmail({
      ...RECORD,
      name: null,
      renewal: "none",
    });
    expect(text).toContain("on record");
    expect(text).not.toContain("will not renew");
    expect(text).not.toContain("resume");
  });

  it("says that nothing changes yet when nobody was signed in", () => {
    const { text } = buildWithdrawalEmail({ ...RECORD, renewal: "unchanged" });
    expect(text).toContain("nothing changes in your subscription");
    expect(text).not.toMatch(/will not renew|resume/);
  });

  it("is written in German for a German request", () => {
    expect(buildWithdrawalEmail({ ...RECORD, locale: "de" }).subject).toBe(
      "Dein Widerruf des Vertrags über DevStash Pro",
    );
  });
});
