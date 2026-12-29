import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { SKELETON_SNIPPET } from "../scripts/e2e-skeleton-user";
import { randomTestIp } from "./support/sign-in";
import {
  SIGNED_OUT,
  SKELETON_AUTH_FILE,
  VISUAL_AUTH_FILE,
} from "./support/storage-state";

// A button that waits for its request keeps the keyboard focus, while it waits
// and after the answer (spec 40). A `disabled` one drops it on the body. In a
// browser, since jsdom leaves the focus on a disabled button. No test here
// writes: the requests are held, then refused by the server or aborted.

// Holds the page's POSTs back until the returned function lets them go on to the
// server or aborts them.
type Outcome = "continue" | "abort";
async function holdPosts(
  page: Page,
  url: string,
): Promise<(outcome: Outcome) => void> {
  const { promise, resolve } = Promise.withResolvers<Outcome>();
  await page.route(url, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await route[await promise]();
  });
  return resolve;
}

async function expectWaiting(button: Locator) {
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toBeFocused();
}

test.describe("a visitor", () => {
  test.use({ storageState: SIGNED_OUT });

  test("keeps the focus on Sign in when it is refused", async ({ page }) => {
    // Refused sign-ins are counted by address.
    await page.setExtraHTTPHeaders({ "x-forwarded-for": randomTestIp() });
    await page.goto("/sign-in");
    await page
      .getByLabel("Email", { exact: true })
      .fill(`nobody-${Date.now()}@example.test`);
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    const letGo = await holdPosts(page, "**/sign-in*");
    await page
      .getByRole("button", { name: "Sign in", exact: true })
      .press("Enter");
    await expectWaiting(page.getByRole("button", { name: "Signing in…" }));
    letGo("continue");
    await expect(
      page.getByRole("alert").filter({ hasText: /./ }),
    ).toBeVisible();
    const signIn = page.getByRole("button", { name: "Sign in", exact: true });
    await expect(signIn).not.toHaveAttribute("aria-disabled", "true");
    await expect(signIn).toBeFocused();
  });

  test("keeps the focus in the field of the cancellation form", async ({
    page,
  }) => {
    await page.goto("/vertraege-kuendigen");
    const name = page.getByLabel(/^Name/);
    const email = page.getByLabel(/E-Mail/i);
    await name.fill("Test Person");
    await email.fill("nobody@example.test");
    await page.getByRole("radio").first().check();
    const letGo = await holdPosts(page, "**/vertraege-kuendigen*");
    await email.press("Enter");
    await expect(email).not.toBeEditable();
    await expect(email).toBeFocused();
    letGo("abort");
    await expect(
      page.getByRole("alert").filter({ hasText: "/" }),
    ).toBeVisible();
    await expect(email).toBeEditable();
    await expect(email).toBeFocused();
  });
});

test.describe("signed in", () => {
  test.use({ storageState: VISUAL_AUTH_FILE });

  test("keeps the focus on Create when the save fails", async ({ page }) => {
    await page.goto("/collections");
    const dialog = page.getByRole("dialog");
    await expect(async () => {
      await page
        .getByRole("button", { name: "New collection" })
        .first()
        .click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await dialog.getByLabel("Name", { exact: true }).fill("Never saved");
    const letGo = await holdPosts(page, "**/collections*");
    const create = dialog.getByRole("button", { name: /^Creat/ });
    await create.press("Enter");
    await expectWaiting(create);
    letGo("abort");
    await expect(create).not.toHaveAttribute("aria-disabled", "true");
    await expect(create).toBeFocused();
  });
});

test.describe("a card's copy button", () => {
  test.use({
    storageState: SKELETON_AUTH_FILE,
    permissions: ["clipboard-read", "clipboard-write"],
  });

  test("keeps the focus while the text is read and after", async ({
    page,
    holdReads,
  }) => {
    await page.goto("/items/snippets");
    const copy = page.getByRole("button", {
      name: `Copy ${SKELETON_SNIPPET}`,
      exact: true,
    });
    await expect(copy).toBeVisible();
    const release = await holdReads("Item");
    await expect(async () => {
      await copy.press("Enter");
      await expect(copy).toHaveAttribute("aria-disabled", "true", {
        timeout: 1_000,
      });
    }).toPass();
    await expect(copy).toBeFocused();
    await release();
    await expect(page.getByText("Copied to clipboard")).toBeVisible();
    await expect(copy).toBeFocused();
  });
});
