import { expect, test as base, type BrowserContext } from "@playwright/test";
import {
  holdReads,
  type HeldTable,
  type ReleaseReads,
} from "./held/hold-reads";
import { trackAnswers } from "./network";

// Every spec imports `test` and `expect` from here, never from
// @playwright/test (a lint rule says so). The one automatic fixture fails a
// test on any Content-Security-Policy violation, enforced or report-only, on
// any page of any context, also one the test opens itself (ADR 0036): a policy
// that blocks a part of the app shows here. It also tracks the answers of the
// contexts for waitForAnswers (support/network.ts). `holdReads` holds the
// server's answer back (support/held/hold-reads.ts) and releases what the test
// did not, also after a timeout, so no lock outlives its test.
const CSP_MESSAGE = /Content Security Policy/i;

interface Fixtures {
  cspGuard: void;
  holdReads: (...tables: HeldTable[]) => Promise<ReleaseReads>;
}

export const test = base.extend<Fixtures>({
  cspGuard: [
    async ({ browser, context }, use) => {
      const violations: string[] = [];
      const guard = (guarded: BrowserContext) => {
        trackAnswers(guarded);
        guarded.on("console", (message) => {
          if (CSP_MESSAGE.test(message.text())) violations.push(message.text());
        });
      };
      guard(context);
      browser.on("context", guard);
      await use();
      browser.off("context", guard);
      expect(violations, "Content-Security-Policy violations").toEqual([]);
    },
    { auto: true },
  ],
  holdReads: async ({ context }, provide) => {
    const held: ReleaseReads[] = [];
    await provide(async (...tables) => {
      const release = await holdReads(context, ...tables);
      held.push(release);
      return release;
    });
    // Every one is released, also after one that failed.
    const results = await Promise.allSettled(held.map((release) => release()));
    const failed = results.find(({ status }) => status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
  },
});

export { expect };
