import type { Page, Response } from "@playwright/test";
import { createSnippet, itemHeading, uniqueTitle } from "./support/items";
import { waitForAnswers } from "./support/network";
import { expect, test } from "./support/test";

const SESSION_COOKIE = "authjs.session-token=";

interface Answer {
  what: string;
  dest: string | undefined;
  renews: boolean;
}

async function read(response: Response): Promise<Answer> {
  const request = response.request();
  const [asked, answered] = await Promise.all([
    request.allHeaders(),
    response.headersArray(),
  ]);
  return {
    what: `${request.method()} ${new URL(response.url()).pathname}`,
    dest: asked["sec-fetch-dest"],
    renews: answered.some(
      ({ name, value }) =>
        name.toLowerCase() === "set-cookie" && value.startsWith(SESSION_COOKIE),
    ),
  };
}

// The answers of the app's own pages, which all pass the proxy.
function recordAnswers(page: Page) {
  const answers: Promise<Answer>[] = [];
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (/^\/(dashboard|items|favorites|pinned|settings)/.test(pathname)) {
      answers.push(read(response));
    }
  });
  return () => Promise.all(answers);
}

// A renewed cookie on an answer that comes after a sign-out would bring the
// session back (ADR 0037). Which answers carry one is not a matter of time, so
// this holds with no race to win.
test("only a document load renews the session", async ({ page }) => {
  const title = uniqueTitle("Session renewal");
  const answers = recordAnswers(page);

  await page.goto("/dashboard");
  await waitForAnswers(page);
  // A Server Action, a soft navigation and the intercepted drawer.
  await createSnippet(page, title);
  await itemHeading(page, title).click();
  await expect(page).toHaveURL(/\/items\/snippets\/[^/]+$/);
  await waitForAnswers(page);

  const all = await answers();
  const documents = all.filter(({ dest }) => dest === "document");
  const others = all.filter(({ dest }) => dest !== "document");
  expect(documents.length).toBeGreaterThan(0);
  expect(documents.filter(({ renews }) => !renews)).toEqual([]);
  expect(others.some(({ what }) => what.startsWith("POST"))).toBe(true);
  expect(others.some(({ what }) => what.startsWith("GET"))).toBe(true);
  expect(others.filter(({ renews }) => renews)).toEqual([]);
  // Still signed in, with the cookie of the document.
  await page.reload();
  await expect(page.getByText(title).first()).toBeVisible();
});
