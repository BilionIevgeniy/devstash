import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { changePasswordElsewhere } from "./support/change-password";
import { signInFreshUser } from "./support/fresh-user";
import { SIGNED_OUT } from "./support/storage-state";
import { cutOffSignOut, signOutThroughMenu } from "./support/sign-in";
import { waitForAnswers } from "./support/network";
import { createSnippet, itemHeading, uniqueTitle } from "./support/items";

// A fresh user, since signing out ends the session the saved state would hold.
test.use({ storageState: SIGNED_OUT });

const SIGN_IN_URL = /\/sign-in/;

function userArea(page: Page) {
  return page.getByRole("button", { name: /E2E Tester/ });
}

test("Sign out leads home, and the app then sends the visitor to sign-in", async ({
  page,
}) => {
  await signInFreshUser(page, "free");

  // The user area at the foot of the sidebar opens the account menu.
  await signOutThroughMenu(page, { trigger: userArea(page), item: "Sign out" });
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(
    page.getByRole("link", { name: "Sign in" }).first(),
  ).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(SIGN_IN_URL);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

// Routes the user left stay mounted but hidden (ADR 0037): Back right after a
// sign-out must not bring the last user's pages back, on a shared machine.
test("Back after a sign-out shows none of the user's pages", async ({
  page,
}) => {
  await signInFreshUser(page, "free");
  const title = uniqueTitle("Gone after sign-out");
  await createSnippet(page, title);
  await expect(itemHeading(page, title)).toBeVisible();

  await signOutThroughMenu(page, { trigger: userArea(page), item: "Sign out" });
  await expect(page).toHaveURL(/:\d+\/$/);

  await page.goBack();
  await expect(page.getByText(title)).toHaveCount(0);
  await expect(page).toHaveURL(/\/sign-in|:\d+\/$/);
});

// On the homepage the person would believe to be signed out, with the account
// open behind it.
test("a sign-out that failed stays on the page, says so, and works on the next try", async ({
  page,
}) => {
  await signInFreshUser(page, "free");
  const { count, stop } = await cutOffSignOut(page);
  // Gone with the document, so it tells "stayed" from "about to leave".
  await page.evaluate(() => {
    document.documentElement.dataset.sameDocument = "yes";
  });

  await signOutThroughMenu(page, { trigger: userArea(page), item: "Sign out" });
  const failed = page.getByText("You may still be signed in", { exact: false });
  await expect(failed).toBeVisible();
  await waitForAnswers(page);

  expect(count()).toBe(1);
  await expect(page.locator("html")).toHaveAttribute(
    "data-same-document",
    "yes",
  );
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(failed).toBeVisible();

  await stop();
  await signOutThroughMenu(page, { trigger: userArea(page), item: "Sign out" });
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(SIGN_IN_URL);
});

test("a sign-out that failed still leaves when the session is over", async ({
  page,
  browser,
}) => {
  const email = await signInFreshUser(page, "free");
  const title = uniqueTitle("Gone after a lost sign-out");
  await createSnippet(page, title);
  await expect(itemHeading(page, title)).toBeVisible();
  await waitForAnswers(page);
  await changePasswordElsewhere(browser, email);
  const { count } = await cutOffSignOut(page);

  await signOutThroughMenu(page, { trigger: userArea(page), item: "Sign out" });

  await expect(page).toHaveURL(/:\d+\/$/);
  expect(count()).toBe(1);
  await page.goBack();
  await expect(page.getByText(title)).toHaveCount(0);
  await expect(page).toHaveURL(/\/sign-in|:\d+\/$/);
});

// The phone's menu sits in a modal drawer, under which the page takes no
// pointer.
test("on a phone one tap closes the message of a failed sign-out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signInFreshUser(page, "free");
  await cutOffSignOut(page);
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await expect(async () => {
    await page.getByRole("button", { name: "Open sidebar" }).click();
    await expect(drawer).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await signOutThroughMenu(page, {
    trigger: drawer.getByRole("button", { name: /E2E Tester/ }),
    item: "Sign out",
  });
  const failed = page.getByText("You may still be signed in", { exact: false });
  await expect(failed).toBeVisible();

  await page.getByLabel("Close notification").click();

  await expect(failed).toBeHidden();
});

// A session that ends on the server reaches sign-in through a soft redirect:
// the sign-in page then loads as a new document (FreshAuthDocument), so Back
// cannot bring the hidden routes of that session back (ADR 0037).
test("a session revoked on another device leaves nothing behind for Back", async ({
  page,
  browser,
}) => {
  const email = await signInFreshUser(page, "free");
  const title = uniqueTitle("Gone after revocation");
  await createSnippet(page, title);
  await expect(itemHeading(page, title)).toBeVisible();

  // Another device changes the password, which revokes every session.
  await changePasswordElsewhere(browser, email);

  // The URL is the sign-in page's before its new document has loaded, and Back
  // in between has no page to act on: wait for the document.
  const newDocument = page.waitForEvent("load");
  await page.getByRole("link", { name: "Favorites" }).first().click();
  await expect(page).toHaveURL(SIGN_IN_URL);
  await newDocument;
  await page.goBack();
  await expect(page.getByText(title)).toHaveCount(0);
});
