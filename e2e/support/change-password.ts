import { expect, type Browser, type Page } from "@playwright/test";
import { E2E_USER_PASSWORD } from "../../scripts/e2e-user";
import { signInThroughForm } from "./sign-in";
import { SIGNED_OUT } from "./storage-state";

export const NEW_PASSWORD = "e2e-new-password-42";

// Changes the password of the signed-in fresh user on the settings page, which
// revokes every session of the user and leads to the sign-in page.
export async function changePassword(page: Page): Promise<void> {
  await page.goto("/settings");
  await page
    .getByLabel("Current password", { exact: true })
    .fill(E2E_USER_PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page
    .getByLabel("Confirm new password", { exact: true })
    .fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

// The same on another device of the user: a session that is open here ends on
// the server, and this browser is not told.
export async function changePasswordElsewhere(
  browser: Browser,
  email: string,
): Promise<void> {
  const context = await browser.newContext({ storageState: SIGNED_OUT });
  const page = await context.newPage();
  await signInThroughForm(page, email);
  await page.waitForURL(/\/dashboard$/);
  await changePassword(page);
  await context.close();
}
