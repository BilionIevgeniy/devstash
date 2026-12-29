import { expect, test } from "./support/test";
import { E2E_USER_PASSWORD } from "../scripts/e2e-user";
import { changePassword, NEW_PASSWORD } from "./support/change-password";
import { signInFreshUser } from "./support/fresh-user";
import { signInThroughForm } from "./support/sign-in";
import { SIGNED_OUT } from "./support/storage-state";

// A password change revokes every session of its user and signs this browser
// out through a Server Action that redirects (ChangePasswordForm). A fresh
// user every time (ADR 0035): a retry must not meet a password it does not
// know, and the password check is rate-limited per user. Reset and confirm-
// email need a token from an email and stay with the component tests.
test.use({ storageState: SIGNED_OUT });

test("a changed password signs the user out, and only the new one signs in", async ({
  page,
}) => {
  const email = await signInFreshUser(page, "free");

  await changePassword(page);
  await expect(
    page.getByText("Password updated. Please sign in again."),
  ).toBeVisible();

  await signInThroughForm(page, email, E2E_USER_PASSWORD);
  await expect(page.getByText("Invalid email or password")).toBeVisible();

  await signInThroughForm(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);
});
