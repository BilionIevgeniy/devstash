import { expect, test } from "./support/test";
import { waitForAnswers } from "./support/network";
import { SIGNED_OUT } from "./support/storage-state";

// An email link finished while another account is signed in leads here: the
// page says what was done and offers to sign out. The session of this test is
// its own copy of the saved one, so signing out leaves the other tests signed in.
test("the switch page names the finished step and signs out on request", async ({
  page,
}) => {
  await page.goto("/switch-account?reason=password");

  await expect(
    page.getByRole("heading", { name: "Password updated" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Stay signed in" }),
  ).toHaveAttribute("href", "/dashboard");

  await page
    .getByRole("button", { name: "Sign out and switch account" })
    .click();

  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in/);
});

// The form's action rejects, so the error page takes over: nobody is told that
// the account changed. Trying again brings the page and the button back.
test("a switch that failed shows the error page, and works on the next try", async ({
  page,
}) => {
  await page.goto("/switch-account?reason=password");
  const button = page.getByRole("button", {
    name: "Sign out and switch account",
  });
  await page.route("**/switch-account*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await waitForAnswers(page);
  await button.click();
  const retry = page.getByRole("button", { name: /Try again/ });
  await expect(retry).toBeVisible();

  await page.unroute("**/switch-account*");
  await retry.click();
  await button.click();

  await expect(page).toHaveURL(/\/sign-in$/);
});

test.describe("signed out", () => {
  test.use({ storageState: SIGNED_OUT });

  test("the switch page sends a visitor to sign-in", async ({ page }) => {
    await page.goto("/switch-account?reason=email");
    await expect(page).toHaveURL(/\/sign-in$/);
  });
});
