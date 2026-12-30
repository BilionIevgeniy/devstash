import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { E2E_LIST_ROWS } from "../scripts/e2e-user";
import { signInFreshUser } from "./support/fresh-user";
import { waitForAnswers } from "./support/network";
import { LISTS_AUTH_FILE, SIGNED_OUT } from "./support/storage-state";

// The endless lists of /favorites and /pinned (ADR 0025), as the second seeded
// user, who has 40 snippets that are all starred and pinned. Read-only, so
// --repeat-each needs no more rows.
test.use({ storageState: LISTS_AUTH_FILE });

const FAVORITES_PAGE = 30;
const PINNED_GROUP_PAGE = 10;

function favoriteStars(page: Page) {
  return page.getByRole("button", { name: /^Favorite List item/ });
}

function pinButtons(page: Page) {
  return page.getByRole("button", { name: /^Pin List item/ });
}

function row(page: Page, n: number) {
  const title = `List item ${String(n).padStart(2, "0")}`;
  return page.getByRole("button", { name: `Favorite ${title}`, exact: true });
}

// The sentinel works only once React has hydrated the list, so the scroll to
// the end is repeated until the next page has come.
async function scrollToAll(page: Page) {
  await expect(async () => {
    await page
      .getByRole("button", { name: "Load more" })
      .scrollIntoViewIfNeeded();
    await expect(favoriteStars(page)).toHaveCount(E2E_LIST_ROWS, {
      timeout: 2_000,
    });
  }).toPass();
}

test("scrolling /favorites loads the rest after the first page", async ({
  page,
}) => {
  await page.goto("/favorites");

  await expect(
    page.getByRole("heading", { name: `Items (${E2E_LIST_ROWS})` }),
  ).toBeVisible();
  await expect(favoriteStars(page)).toHaveCount(FAVORITES_PAGE);
  // Newest first: the last one starred leads.
  await expect(favoriteStars(page).first()).toHaveAccessibleName(
    "Favorite List item 40",
  );

  await scrollToAll(page);
  await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
});

// Scrolls <main> until the end of the list is 200 px below its edge. The button
// stands a few pixels under the sentinel; a scroll to it would load the next
// page with any margin. The viewport is fixed: a window of 900 px asks for the
// second page without a scroll (ADR 0025).
async function scrollNearTheEnd(page: Page) {
  const loadMore = await page
    .getByRole("button", { name: "Load more" })
    .elementHandle();
  const pixelsBelowEdge = await page
    .getByRole("main")
    .evaluate((scroller, button) => {
      if (!button) throw new Error("no Load more button");
      const distance = () =>
        button.getBoundingClientRect().top -
        scroller.getBoundingClientRect().bottom;
      scroller.scrollTop += distance() - 200;
      return distance();
    }, loadMore);
  expect(Math.round(pixelsBelowEdge)).toBe(200);
}

test("the next page of /favorites comes before the end is on screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/favorites");
  await expect(favoriteStars(page)).toHaveCount(FAVORITES_PAGE);

  await scrollNearTheEnd(page);

  await expect(favoriteStars(page)).toHaveCount(E2E_LIST_ROWS);
});

test.describe("with many favorites", () => {
  test.use({ storageState: SIGNED_OUT });

  test("coming near the end of /favorites once loads one page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await signInFreshUser(page, "many-favorites");
    await page.goto("/favorites");
    const stars = page.getByRole("button", { name: /^Favorite Favorite / });
    await expect(stars).toHaveCount(FAVORITES_PAGE);
    await waitForAnswers(page);

    await scrollNearTheEnd(page);

    await expect(stars).not.toHaveCount(FAVORITES_PAGE);
    await waitForAnswers(page);
    await expect(stars).toHaveCount(FAVORITES_PAGE * 2);
  });
});

test("Back to /favorites keeps every page loaded and the place", async ({
  page,
}) => {
  await page.goto("/favorites");
  await scrollToAll(page);
  await row(page, 5).scrollIntoViewIfNeeded();
  await expect(row(page, 5)).toBeInViewport();

  await page.getByRole("link", { name: "View all pinned" }).click();
  await expect(page).toHaveURL(/\/pinned$/);
  await page.goBack();

  await expect(page).toHaveURL(/\/favorites$/);
  await expect(favoriteStars(page)).toHaveCount(E2E_LIST_ROWS);
  await expect(row(page, 5)).toBeInViewport();
});

test("the sort of /favorites is read on the server after a reload", async ({
  page,
}) => {
  await page.goto("/favorites?itemSort=a-z");

  await expect(favoriteStars(page).first()).toHaveAccessibleName(
    "Favorite List item 01",
  );
  await expect(favoriteStars(page)).toHaveCount(FAVORITES_PAGE);
});

test("a /pinned group shows ten and more on Show more, by keyboard", async ({
  page,
}) => {
  await page.goto("/pinned");
  await expect(
    page.getByRole("button", { name: `Snippets (${E2E_LIST_ROWS})` }),
  ).toBeVisible();
  await expect(pinButtons(page)).toHaveCount(PINNED_GROUP_PAGE);

  // A key press before React has hydrated the button does nothing, so it is
  // repeated until the next page has started to come, and only then counted.
  const showMore = page.getByRole("button", { name: "Show more" });
  await expect(async () => {
    await showMore.focus();
    await page.keyboard.press("Enter");
    await expect(pinButtons(page)).not.toHaveCount(PINNED_GROUP_PAGE, {
      timeout: 2_000,
    });
  }).toPass();
  await expect(pinButtons(page)).toHaveCount(PINNED_GROUP_PAGE * 2);

  // The first new row takes the focus, so the keyboard goes on forward.
  await expect(
    page.getByRole("button", { name: /^List item 30/ }),
  ).toBeFocused();
});
