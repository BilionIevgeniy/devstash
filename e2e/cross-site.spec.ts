import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "./support/test";
import { signInFreshUser } from "./support/fresh-user";
import { E2E_ORIGIN, SIGNED_OUT } from "./support/storage-state";

// A page of another site (ADR 0041). 127.0.0.1 and localhost are two sites for
// the browser, and the headers are its own, which no unit test can show. The
// registration is refused for its type, before Sec-Fetch-Site is read; the
// export, a GET, for the browser's "cross-site".
test.use({ storageState: SIGNED_OUT });

let foreign: Server;
let foreignUrl: string;

test.beforeAll(async () => {
  foreign = createServer((_request, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(
      `<!doctype html><title>Foreign</title><a href="${E2E_ORIGIN}/api/export">Win a prize</a>`,
    );
  });
  await new Promise<void>((resolve) => {
    foreign.listen(0, "127.0.0.1", resolve);
  });
  foreignUrl = `http://127.0.0.1:${(foreign.address() as AddressInfo).port}/`;
});

test.afterAll(async () => {
  await new Promise((resolve) => foreign.close(resolve));
});

test("a foreign page cannot register an account", async ({ page }) => {
  await page.goto(foreignUrl);
  const answered = page.waitForResponse(`${E2E_ORIGIN}/api/auth/register`);
  // A type that needs no preflight, so the request does reach the server.
  await page.evaluate(async (url) => {
    await fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        name: "Nobody",
        email: "nobody@devstash.test",
        password: "a long password",
        confirmPassword: "a long password",
      }),
    });
  }, `${E2E_ORIGIN}/api/auth/register`);

  expect((await answered).status()).toBe(415);
});

test("a foreign link to the export spends nothing", async ({ page }) => {
  await signInFreshUser(page, "pro");

  await page.goto(foreignUrl);
  const [answer] = await Promise.all([
    page.waitForResponse(`${E2E_ORIGIN}/api/export`),
    page.getByRole("link", { name: "Win a prize" }).click(),
  ]);
  expect(answer.status()).toBe(403);

  // And the page still exports: one a minute, not used up by the link. The 403
  // is the proof; the limiter may forget a spent export when a minute turns.
  await page.goto("/settings");
  await expect(async () => {
    await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      page.getByRole("button", { name: "Export JSON" }).click(),
    ]);
  }).toPass();
});
