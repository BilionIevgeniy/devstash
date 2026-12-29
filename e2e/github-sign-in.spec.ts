import type { Browser, Page } from "@playwright/test";
import { E2E_USER_PASSWORD } from "../scripts/e2e-user";
import { signInFreshUser } from "./support/fresh-user";
import { serverLog } from "./support/ingest";
import { waitForAnswers } from "./support/network";
import { signInThroughForm } from "./support/sign-in";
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

// The password change of another device, which ends every session of the user.
async function changePasswordElsewhere(browser: Browser, email: string) {
  const context = await browser.newContext({ storageState: SIGNED_OUT });
  const page = await context.newPage();
  await signInThroughForm(page, email);
  await page.waitForURL(/\/dashboard$/);
  await page.goto("/settings");
  await page
    .getByLabel("Current password", { exact: true })
    .fill(E2E_USER_PASSWORD);
  for (const label of ["New password", "Confirm new password"]) {
    await page.getByLabel(label, { exact: true }).fill("e2e-elsewhere-42");
  }
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await context.close();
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
