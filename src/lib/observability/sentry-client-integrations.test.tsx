import { captureException, close, flush, getClient } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
// The relative path: `@/lib/observability/sentry` is the stub of vitest.shared.mts.
import { initSentryClient } from "./sentry";

// The real SDK, in its browser build, not a mock: the list of names in
// lib/observability/sentry.ts is applied to the list the Next.js SDK really builds, which has
// integrations of its own that the public `getDefaultIntegrations` does not
// return. A name that changes in a new version either drops a reporter (an
// error goes unreported) or lets an integration through that sends data on its
// own, and nothing else would see it (ADR 0016).
//
// Vitest resolves the package to its server build, because it does not set the
// `browser` condition of the package's export map, so the browser build is
// loaded by its path.
vi.mock("@sentry/nextjs", async () => {
  const { createRequire } = await import("node:module");
  const { dirname } = await import("node:path");
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve("@sentry/nextjs/package.json"));
  // The CommonJS build: the ES module one imports `next/router` without an
  // extension, which Node cannot resolve outside Next.js.
  return require(`${root}/build/cjs/index.client.js`);
});

afterEach(async () => {
  await close();
  vi.unstubAllEnvs();
});

describe("initSentryClient with the real SDK", () => {
  it("starts exactly the integrations that report errors", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.de.sentry.io/2");

    initSentryClient();

    expect(getClient()?.getIntegrationNames().sort()).toEqual([
      "BrowserApiErrors",
      "Dedupe",
      "EventFilters",
      "FunctionToString",
      "GlobalHandlers",
      "LinkedErrors",
      "NextjsClientStackFrameNormalization",
    ]);
  });

  it("sends no address of a page as the file of a frame", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.de.sentry.io/2");
    const sent: string[] = [];
    initSentryClient();
    // After every integration and beforeSend: the event as it leaves.
    getClient()?.on("beforeSendEvent", (event) => {
      sent.push(JSON.stringify(event));
    });
    const failure = Object.assign(new TypeError("x"), {
      stack: [
        "TypeError: x",
        "    at onClick (https://devstash.test/items/therapie-notizen:1:20)",
        "    at run (https://devstash.test/_next/static/chunks/ab.js:3:7)",
      ].join("\n"),
    });

    captureException(failure);
    await flush(1_000);

    expect(sent.join("")).toContain("_next/static/chunks/ab.js");
    expect(sent.join("")).not.toContain("therapie");
  });
});
