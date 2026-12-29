import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import {
  SKELETON_COLLECTION,
  SKELETON_NOTE,
} from "../scripts/e2e-skeleton-user";
import { itemLink } from "./support/items";
import { SIGNED_OUT, SKELETON_AUTH_FILE } from "./support/storage-state";

// Every page names itself in the tab and the history (WCAG 2.4.2): the app's
// and the auth pages through the template of their layouts, in the language
// of the request; the marketing pages keep their own titles, which already end
// in the brand.
test("the app's pages are named, also after a link and Back", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveTitle("Dashboard | DevStash");
  await page.goto("/items/snippets");
  await expect(page).toHaveTitle("Snippets | DevStash");

  await page
    .getByRole("complementary")
    .getByRole("link", { name: /^Notes/ })
    .click();
  await expect(page).toHaveURL(/\/items\/notes$/);
  await expect(page).toHaveTitle("Notes | DevStash");
  await page.goBack();
  await expect(page).toHaveTitle("Snippets | DevStash");
});

test.describe("signed out", () => {
  test.use({ storageState: SIGNED_OUT });

  test("the auth and marketing pages keep their titles", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page).toHaveTitle("Sign in | DevStash");
    await page.goto("/agb");
    await expect(page).toHaveTitle("AGB / Terms - DevStash");
    await page.goto("/");
    await expect(page).toHaveTitle(/^DevStash - /);
  });
});

// Next's route announcer reads the title when a navigation commits, which is
// when the loading state shows, and not again when the page's own title comes
// (spec 40). With the answer held back, the title and what is spoken must name
// the target already, never the page that was left.
test.describe("while a page loads after a link", () => {
  test.use({ storageState: SKELETON_AUTH_FILE });

  const spoken = (page: Page) =>
    page.locator("next-route-announcer").getByRole("alert");

  for (const { from, link, loading, settled, inDialog = false } of [
    {
      from: "/dashboard",
      link: (page: Page) =>
        page
          .getByRole("complementary")
          .getByRole("link", { name: /^Notes/ })
          .first(),
      loading: "Notes | DevStash",
      settled: "Notes | DevStash",
    },
    {
      from: "/items/notes",
      link: (page: Page) =>
        page.getByRole("link", { name: "Favorites", exact: true }).first(),
      loading: "Favorites | DevStash",
      settled: "Favorites | DevStash",
    },
    {
      from: "/collections",
      link: (page: Page) =>
        page
          .getByRole("main")
          .getByRole("link", { name: SKELETON_COLLECTION, exact: true }),
      // Its name comes with its data.
      loading: "Collection | DevStash",
      settled: `${SKELETON_COLLECTION} | DevStash`,
    },
    {
      from: "/items/notes",
      link: (page: Page) => itemLink(page, SKELETON_NOTE),
      // The drawer hides the page behind it, the announcer too, and says its
      // own name: only the title is the page's.
      inDialog: true,
      loading: "Item | DevStash",
      settled: `${SKELETON_NOTE} | DevStash`,
    },
  ]) {
    test(`${from} to "${settled}" names the page that comes`, async ({
      page,
      holdReads,
    }) => {
      await page.goto(from);
      await expect(link(page)).toBeVisible();
      const release = await holdReads("User");
      await link(page).click();

      await expect(page).toHaveTitle(loading);
      if (!inDialog) await expect(spoken(page)).toHaveText(loading);
      await release();
      await expect(page).toHaveTitle(settled);

      await page.goBack();
      await expect(page).not.toHaveTitle(settled);
      await expect(page).not.toHaveTitle("DevStash");
    });
  }
});
