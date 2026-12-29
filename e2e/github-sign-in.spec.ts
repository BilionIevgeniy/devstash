import type { Page } from "@playwright/test";
import { changePasswordElsewhere } from "./support/change-password";
import { signInFreshUser } from "./support/fresh-user";
import { serverLog } from "./support/ingest";
import { waitForAnswers } from "./support/network";
import { SIGNED_OUT } from "./support/storage-state";
import { expect, test } from "./support/test";

// The GitHub sign-in up to GitHub's door and back from it with a failure.
// GitHub itself is never reached, and a good answer needs its token endpoint,
// which the server calls: the linking rules are unit-tested (foreign-sign-in).
test.use({ storageState: SIGNED_OUT });

const NOT_COMPLETED = "The GitHub sign-in was not completed. Please try again";

async function cookieValue(page: Page, name: string) {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === name)?.value;
}

test("the GitHub button ends a session that died on another device", async ({
  page,
  browser,
}) => {
  const email = await signInFreshUser(page, "free");
  await waitForAnswers(page);
  await changePasswordElsewhere(browser, email);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);
  // A late answer of the proxy would bring the dead cookie back after the click.
  await waitForAnswers(page);
  // The page cannot remove the dead cookie. Without it the test proves nothing.
  expect(await cookieValue(page, "authjs.session-token")).toBeTruthy();

  await page.route("https://github.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>GitHub</h1>" }),
  );
  await page.getByRole("button", { name: "Sign in with GitHub" }).click();
  await expect(page.getByRole("heading", { name: "GitHub" })).toBeVisible();

  expect(await cookieValue(page, "authjs.session-token")).toBeUndefined();
  expect(await cookieValue(page, "authjs.pkce.code_verifier")).toBeTruthy();
  expect(
    decodeURIComponent((await cookieValue(page, "authjs.callback-url")) ?? ""),
  ).toMatch(/\/dashboard$/);
});

test("a GitHub answer opened again leads to the sign-in page", async ({
  page,
}) => {
  await page.goto("/api/auth/callback/github?code=used");

  await expect(page).toHaveURL(/\/sign-in\?error=/);
  await expect(page.getByText(NOT_COMPLETED)).toBeVisible();
});

test("Cancel on GitHub is explained, and is a line in the log, no failure", async ({
  page,
}) => {
  const refusals = async () =>
    (await serverLog()).split("Auth.js refused a request: OAuthCallbackError")
      .length;
  const before = await refusals();

  await page.goto("/api/auth/callback/github?error=access_denied");

  await expect(page.getByText(NOT_COMPLETED)).toBeVisible();
  await expect.poll(refusals).toBe(before + 1);
});

test("GitHub refusing our OAuth app is a failure in the log", async ({
  page,
}) => {
  const reports = async () =>
    (await serverLog()).split(
      '"level":"error","message":"GitHub refuses our OAuth app: redirect_uri_mismatch"',
    ).length;
  const before = await reports();

  await page.goto("/api/auth/callback/github?error=redirect_uri_mismatch");

  await expect(page.getByText(NOT_COMPLETED)).toBeVisible();
  await expect.poll(reports).toBe(before + 1);
});
