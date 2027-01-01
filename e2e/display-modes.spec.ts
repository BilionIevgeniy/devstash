import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { expectNoSeriousViolations } from "./support/axe";
import { expectFocusMark } from "./support/focus-mark";
import { signInFreshUser } from "./support/fresh-user";
import {
  itemHeading,
  itemLink,
  openCreateDialog,
  uniqueTitle,
} from "./support/items";
import { cutOffSignOut, signOutThroughMenu } from "./support/sign-in";
import {
  SIGNED_OUT,
  SKELETON_AUTH_FILE,
  VISUAL_AUTH_FILE,
} from "./support/storage-state";
import { PAINTED_THEMES, startInTheme } from "./support/theme";

// What a display mode of the system or the browser may not take away (spec
// 32): the focus mark in forced colors, a calm screen under reduced motion,
// and the contrast of a set pin in both themes.

test.describe("forced colors", () => {
  test.use({
    storageState: VISUAL_AUTH_FILE,
    contextOptions: { forcedColors: "active", reducedMotion: "reduce" },
  });

  const main = (page: Page) => page.getByRole("main");
  const CONTROLS: {
    name: string;
    path: string;
    find: (page: Page) => Locator;
    inset?: boolean;
  }[] = [
    {
      name: "the logo",
      path: "/dashboard",
      find: (page) => page.getByRole("link", { name: "DevStash" }).first(),
    },
    {
      name: "the user menu",
      path: "/dashboard",
      find: (page) => page.getByRole("button", { name: /Visual Tester/ }),
    },
    {
      name: "a button",
      path: "/dashboard",
      find: (page) =>
        page.getByRole("button", { name: "New collection" }).first(),
    },
    {
      name: "a row of the dashboard",
      path: "/dashboard",
      find: (page) =>
        main(page)
          .getByRole("button", { name: /Next\.js docs/ })
          .first(),
    },
    {
      name: "a row of the favorites",
      path: "/favorites",
      find: (page) =>
        main(page)
          .getByRole("button", { name: /useDebounce hook/ })
          .first(),
      inset: true,
    },
    {
      name: "a card of a type page",
      path: "/items/notes",
      find: (page) => itemLink(page, "Release checklist"),
    },
    {
      name: "a select",
      path: "/items/notes",
      find: (page) => main(page).getByRole("combobox").first(),
    },
  ];

  for (const { name, path, find, inset } of CONTROLS) {
    test(`${name} shows its focus`, async ({ page }) => {
      await page.goto(path);
      const control = find(page);
      await expect(control).toBeVisible();
      await expectFocusMark(page, control, { inset });
    });
  }

  test.describe("a list that clips what leaves it", () => {
    test.use({ storageState: SKELETON_AUTH_FILE });

    test("shows the focus of a file's row", async ({ page }) => {
      await page.goto("/items/files");
      const row = main(page).getByRole("link", { name: /Skeleton file 1/ });
      await expect(row).toBeVisible();
      await expectFocusMark(page, row, { inset: true });
    });
  });

  test("a collection's card shows its focus", async ({ page }) => {
    await page.goto("/collections");
    const link = main(page).getByRole("link", { name: "React Patterns" });
    // The link covers the card, and so does its mark.
    const card = main(page)
      .locator("div")
      .filter({ has: page.getByRole("link", { name: "React Patterns" }) })
      .last()
      .locator("xpath=..");
    await expectFocusMark(page, link, { mark: card });
  });

  test("the editor and the fields of a dialog show their focus", async ({
    page,
  }) => {
    const dialog = await openCreateDialog(page, "/items/notes", "Note");
    await expectFocusMark(page, dialog.getByLabel("Title", { exact: true }));
    const editor = dialog.getByRole("textbox", { name: "Content" });
    await expectFocusMark(page, editor, {
      mark: editor.locator("xpath=../.."),
    });
    await dialog.getByRole("tab", { name: "Preview" }).click();
    await expectFocusMark(page, dialog.getByRole("tabpanel"), { inset: true });
  });

  test("the item of a menu that has the focus stands out", async ({ page }) => {
    await page.goto("/dashboard");
    const menu = page.getByRole("menu");
    await expect(async () => {
      await page.getByRole("button", { name: /Visual Tester/ }).click();
      await expect(menu).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await page.keyboard.press("ArrowDown");
    const outlines = await menu.getByRole("menuitem").evaluateAll((items) =>
      items.map((item) => ({
        focused: item === document.activeElement,
        outlined: getComputedStyle(item).outlineStyle !== "none",
      })),
    );
    expect(outlines.filter(({ outlined }) => outlined)).toEqual([
      { focused: true, outlined: true },
    ]);
  });

  test("a message that stays and its close button", async ({ page }) => {
    await page.goto("/dashboard");
    await cutOffSignOut(page);
    await signOutThroughMenu(page, {
      trigger: page.getByRole("button", { name: /Visual Tester/ }),
      item: "Sign out",
    });
    const close = page.getByLabel("Close notification");
    await expect(close).toBeVisible();
    await expectFocusMark(
      page,
      page.getByRole("listitem").filter({ has: close }),
    );
  });

  test.describe("a visitor", () => {
    test.use({ storageState: SIGNED_OUT });

    test("sees the focus on the homepage's button", async ({ page }) => {
      await page.goto("/");
      const button = page
        .getByRole("banner")
        .getByRole("link", { name: "Get Started", exact: true });
      await expect(button).toBeVisible();
      await expectFocusMark(page, button);
    });
  });
});

test.describe("reduced motion", () => {
  test.use({
    storageState: VISUAL_AUTH_FILE,
    viewport: { width: 375, height: 800 },
    contextOptions: { reducedMotion: "reduce" },
  });

  // Every keyframe a sheet runs, in and out: the fade stays, the slide goes.
  test("a sheet fades in and out and does not slide", async ({ page }) => {
    await page.addInitScript(() => {
      const frames: { name: string; transform: string }[] = [];
      Object.assign(window, { sheetFrames: frames });
      document.addEventListener("animationstart", (event) => {
        const target = event.target as Element;
        if (target.getAttribute("data-slot") !== "sheet-content") return;
        for (const animation of target.getAnimations()) {
          for (const frame of (
            animation.effect as KeyframeEffect
          ).getKeyframes()) {
            const transform = String(frame.transform ?? "none");
            frames.push({ name: event.animationName, transform });
          }
        }
      });
    });
    await page.goto("/dashboard");
    const sheet = page.getByRole("dialog", { name: "Navigation" });
    await expect(async () => {
      await page.getByRole("button", { name: "Open sidebar" }).click();
      await expect(sheet).toBeVisible({ timeout: 1_000 });
    }).toPass();
    const readFrames = () =>
      page.evaluate(
        () =>
          (
            window as unknown as {
              sheetFrames: { name: string; transform: string }[];
            }
          ).sheetFrames,
      );
    // Visible from its first frame, before the browser reports the animation:
    // an Escape in between would end it unseen.
    await expect
      .poll(async () => (await readFrames()).length)
      .toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    const frames = await readFrames();
    expect(new Set(frames.map(({ name }) => name))).toEqual(
      new Set(["enter", "exit"]),
    );
    const still =
      /^(none|translate3d\(0px, 0px, 0px\) scale3d\(1, 1, 1\) rotate\(0(deg)?\))$/;
    expect(frames.filter(({ transform }) => !still.test(transform))).toEqual(
      [],
    );
  });
});

test.describe("the ring in normal colours", () => {
  test.use({ storageState: VISUAL_AUTH_FILE });

  // Visible first: what has streamed in but is not shown yet takes no focus.
  const ringOf = async (control: Locator) => {
    await expect(control).toBeVisible();
    return control.evaluate((element: HTMLElement) => {
      element.style.transition = "none";
      element.focus({ focusVisible: true } as FocusOptions);
      const focused = getComputedStyle(element).boxShadow;
      element.blur();
      return { focused, rest: getComputedStyle(element).boxShadow };
    });
  };
  const HALF = /\/ 0\.\d+\) 0px 0px 0px [23]px/;

  test("is at full strength where it is the only mark", async ({ page }) => {
    await page.goto("/settings");
    const userMenu = page.getByRole("button", { name: /Visual Tester/ });
    const { focused, rest } = await ringOf(userMenu);
    expect(focused).not.toBe(rest);
    expect(focused).not.toMatch(HALF);
  });

  test("changes on a field that is already marked invalid", async ({
    page,
  }) => {
    await page.goto("/settings");
    const field = page.getByLabel("Current password");
    await expect(field).toBeVisible();
    await field.evaluate((element) =>
      element.setAttribute("aria-invalid", "true"),
    );
    const { focused, rest } = await ringOf(field);
    expect(rest).toMatch(HALF);
    expect(focused).not.toMatch(HALF);
  });
});

for (const theme of PAINTED_THEMES) {
  test.describe(`a set pin, ${theme}`, () => {
    test.use({ storageState: SIGNED_OUT });

    // A prompt's violet is 4.23:1 on the dark card: enough for an icon only.
    test("keeps the contrast of its label", async ({ page }) => {
      await startInTheme(page, theme);
      await signInFreshUser(page, "free");
      const title = uniqueTitle("Pinned prompt");
      const dialog = await openCreateDialog(page, "/items/prompts", "Prompt");
      await dialog.getByLabel("Title", { exact: true }).fill(title);
      await dialog.getByRole("button", { name: "Create", exact: true }).click();
      await expect(itemHeading(page, title)).toBeVisible();
      await itemLink(page, title).click();

      const pin = page
        .getByRole("dialog", { name: title })
        .getByRole("button", { name: "Pin", exact: true });
      await expect(pin).toHaveAttribute("aria-pressed", "false");
      await pin.click();
      await expect(pin).toHaveAttribute("aria-pressed", "true");
      await expect(pin).not.toHaveAttribute("aria-disabled", "true");
      await expectNoSeriousViolations(page); // the pointer is still on it
      await page.mouse.move(0, 0);
      await expectNoSeriousViolations(page);
    });
  });
}

test.describe("the narrowest phone", () => {
  test.use({
    storageState: SKELETON_AUTH_FILE,
    viewport: { width: 320, height: 800 },
  });

  test("holds the loading state of an item's page", async ({
    page,
    holdReads,
  }) => {
    await page.goto("/items/snippets");
    const href = await page
      .getByRole("main")
      .getByRole("link")
      .filter({ has: page.getByRole("heading", { level: 2 }) })
      .first()
      .getAttribute("href");
    const release = await holdReads("Item");
    await page.goto(href ?? "/", { waitUntil: "commit" });
    await expect(
      page.getByRole("status", { name: "Loading item" }).first(),
    ).toBeVisible();
    const overflow = await page
      .getByRole("main")
      .evaluate((main) => main.scrollWidth - main.clientWidth);
    expect(overflow).toBe(0);
    await release();
  });
});
