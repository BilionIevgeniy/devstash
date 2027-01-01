import type { Page } from "@playwright/test";
import { signInFreshUser } from "./support/fresh-user";
import {
  createSnippet,
  itemHeading,
  itemLink,
  uniqueTitle,
} from "./support/items";
import { openPalette } from "./support/palette";
import { SIGNED_OUT } from "./support/storage-state";
import { expect, test } from "./support/test";

// With Cache Components, Next.js keeps the routes a user left mounted but
// hidden (React's <Activity>), so their state comes back with them; effects
// are cleaned up while hidden and run again on return (ADR 0037). These
// journeys pin what must not come back, and what must still work.

test("the code editor still takes input after Back to the item", async ({
  page,
}) => {
  const title = uniqueTitle("Activity editor");
  await createSnippet(page, title);
  const href = await itemLink(page, title).getAttribute("href");
  await page.goto(href ?? "/");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Content", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Favorites" }).first().click();
  await expect(page).toHaveURL(/\/favorites$/);
  await page.goBack();
  await expect(page).toHaveURL(href ?? "/");

  // The view mounted anew while hidden, so it comes back in view mode.
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  await expect(edit).toBeVisible();
  await edit.click();
  // Monaco's handle: a click on the label focuses it once it has mounted.
  await expect(async () => {
    await page.getByText("Content", { exact: true }).click();
    await expect(page.getByLabel("Content", { exact: true })).toBeFocused({
      timeout: 1_000,
    });
  }).toPass();
  await page.keyboard.type("echo back-again");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText("echo back-again")).toBeVisible();
});

test("a confirmation left open in the drawer is closed after Back and Forward", async ({
  page,
}) => {
  const title = uniqueTitle("Activity drawer");
  await createSnippet(page, title);
  await itemLink(page, title).click();
  const drawer = page.getByRole("dialog", { name: title, exact: true });
  await drawer
    .getByRole("button", { name: `Delete ${title}`, exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(drawer).toBeHidden();

  await page.goForward();
  await expect(drawer).toBeVisible();
  await expect(page.getByRole("alertdialog")).toBeHidden();
});

test.describe("a password typed and left", () => {
  test.use({ storageState: SIGNED_OUT });

  test("is gone when the user comes back to the settings", async ({ page }) => {
    await signInFreshUser(page, "free");
    await page.goto("/settings");
    const current = page.getByLabel("Current password", { exact: true });
    await current.fill("typed-and-left");

    await page.getByRole("link", { name: "Favorites" }).first().click();
    await expect(page).toHaveURL(/\/favorites$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/settings$/);

    await expect(current).toHaveValue("");
  });

  test("is gone when the user comes back to sign-in", async ({ page }) => {
    await page.goto("/sign-in");
    const password = page.getByLabel("Password", { exact: true });
    await password.fill("typed-and-left");

    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/sign-in$/);

    await expect(password).toHaveValue("");
  });
});

// A search of the whole document finds the elements of a hidden page too: a row
// that takes no focus, a dialog nobody sees (spec 41).
test.describe("a page that was left", () => {
  test.use({ storageState: SIGNED_OUT });

  // A user with two snippets of their own, on the dashboard, which shows them.
  async function onDashboardWithTwo(page: Page): Promise<[string, string]> {
    await signInFreshUser(page, "free");
    const older = uniqueTitle("Left older");
    const newer = uniqueTitle("Left newer");
    await createSnippet(page, older);
    await createSnippet(page, newer);
    await page.goto("/dashboard");
    await expect(rowOf(page, older).first()).toBeVisible();
    return [older, newer];
  }

  const rowOf = (page: Page, title: string) =>
    page
      .getByRole("main")
      .getByRole("button")
      .filter({ has: page.getByRole("heading", { name: title, exact: true }) });

  test("gets no focus when the last card of the next one is deleted", async ({
    page,
  }) => {
    const [older, newer] = await onDashboardWithTwo(page);
    await page
      .getByRole("complementary")
      .getByRole("link", { name: /^Snippets/ })
      .click();
    await expect(itemHeading(page, older)).toBeVisible();

    await itemLink(page, older).click();
    const drawer = page.getByRole("dialog", { name: older, exact: true });
    await drawer
      .getByRole("button", { name: `Delete ${older}`, exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    // The drawer's title is a heading of the same name until it has closed.
    await expect(drawer).toBeHidden();
    await expect(itemHeading(page, older)).toBeHidden();
    await expect(itemLink(page, newer)).toBeFocused();
  });

  test("gets the focus back neither from the palette nor from an open item", async ({
    page,
  }) => {
    const [older, newer] = await onDashboardWithTwo(page);
    await rowOf(page, newer).first().click();
    const drawer = page.getByRole("dialog", { name: newer, exact: true });
    await drawer.getByRole("button", { name: "Favorite", exact: true }).click();
    await expect(
      drawer.getByRole("button", { name: "Favorite", exact: true }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    // Its rows have no heading; the row comes before its star and pin.
    const favorite = page
      .getByRole("main")
      .getByRole("button", { name: new RegExp(newer) })
      .first();
    const toFavorites = async () => {
      await page
        .getByRole("link", { name: "Favorites", exact: true })
        .first()
        .click();
      await expect(
        page.getByRole("heading", { level: 1, name: "Favorites" }),
      ).toBeVisible();
      await expect(favorite).toBeVisible();
    };

    await toFavorites();
    await favorite.focus();
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Search", exact: true });
    await expect(palette).toBeVisible();
    await page.goBack();
    await expect(palette).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Search items and collections" }),
    ).toBeFocused();

    await toFavorites();
    await favorite.click();
    await expect(drawer).toBeVisible();
    // Radix gives the focus back after the sheet has gone, so every focus from
    // here on is written down, up to a step that comes later.
    await page.evaluate(() => {
      const focused: string[] = [];
      Object.assign(window, { focused });
      document.addEventListener("focusin", ({ target }) =>
        focused.push((target as Element).textContent ?? ""),
      );
    });
    await page.goBack();
    await expect(drawer).toBeHidden();
    await expect(rowOf(page, older).first()).toBeVisible();
    await openPalette(page);
    const focused = await page.evaluate(
      () => (window as unknown as { focused: string[] }).focused,
    );
    expect(focused.length).toBeGreaterThan(0);
    expect(focused.filter((text) => text.includes("Left "))).toEqual([]);
  });

  // A new user with one collection, on the list of collections.
  async function onCollectionsWithOne(page: Page): Promise<string> {
    await signInFreshUser(page, "free");
    await page.goto("/collections");
    const name = uniqueTitle("Left dialog");
    const create = page.getByRole("dialog", { name: "New collection" });
    await expect(async () => {
      await page
        .getByRole("button", { name: "New collection" })
        .first()
        .click();
      await expect(create).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await create.getByLabel("Name", { exact: true }).fill(name);
    await create.getByRole("button", { name: "Create", exact: true }).click();
    await expect(create).toBeHidden();
    await expect(
      page.getByRole("main").getByRole("link", { name, exact: true }),
    ).toBeVisible();
    return name;
  }

  test("does not keep the palette shut with a dialog left open on it", async ({
    page,
  }) => {
    const name = await onCollectionsWithOne(page);
    await page
      .getByRole("main")
      .getByRole("link", { name, exact: true })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("button", { name: /^Edit/ })
      .first()
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/collections$/);
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(
      page.getByRole("dialog", { name: "Search", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await openPalette(page);
  });

  test("a collection deleted from its card leaves the focus in the content", async ({
    page,
  }) => {
    const name = await onCollectionsWithOne(page);
    const card = page
      .getByRole("main")
      .getByRole("link", { name, exact: true });
    await page
      .getByRole("main")
      .getByRole("button", { name: new RegExp(`^(?!Favorite).*${name}`) })
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();

    await expect(card).toBeHidden();
    await expect(page.getByRole("main")).toBeFocused();
  });
});
