import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { E2E_USER_PASSWORD, requireE2eUserEmail } from "../scripts/e2e-user";
import { signInFreshUser } from "./support/fresh-user";
import { signInThroughForm, signOutThroughMenu } from "./support/sign-in";
import { SIGNED_OUT } from "./support/storage-state";

// The homepage exists twice, `/` and `/de`, both static: the language is the
// page's, never the visitor's browser or cookie (ADR 0024).
test.describe("the homepage in two languages", () => {
  test.use({ storageState: SIGNED_OUT });

  test("/de is German without a cookie", async ({ page }) => {
    await page.goto("/de");

    await expect(page.locator("div[lang=de]").first()).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 1, name: /Entwicklerwissen/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Kostenlos loslegen" }).first(),
    ).toBeVisible();
  });

  test.describe("for a German browser", () => {
    test.use({ locale: "de-DE" });

    test("/ stays English", async ({ page }) => {
      await page.goto("/");

      await expect(
        page.getByRole("heading", { level: 1, name: /Developer Knowledge/ }),
      ).toBeVisible();
    });
  });

  test("the footer links to the other language", async ({ page }) => {
    await page.goto("/");

    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Deutsch", exact: true })
      .click();

    await expect(page).toHaveURL(/\/de$/);
    await expect(
      page.getByRole("heading", { level: 1, name: /Entwicklerwissen/ }),
    ).toBeVisible();
  });

  test.describe("for an English browser", () => {
    test.use({ locale: "en-US" });

    // The switch keeps the place on the page and remembers the choice for
    // the auth pages, which would otherwise follow the browser.
    test("the navbar switch keeps the section and remembers German", async ({
      page,
    }) => {
      const remembered = (url: string) => url.endsWith("/api/locale");

      // A click before hydration is a plain link: no request, no kept
      // position. Then the whole step runs again.
      await expect(async () => {
        await page.goto("/");
        await page
          .getByRole("heading", { name: "Simple, Transparent Pricing" })
          .evaluate((heading) =>
            heading.scrollIntoView({ block: "center", behavior: "instant" }),
          );
        const response = page.waitForResponse(
          (answer) => remembered(answer.url()) && answer.status() === 204,
          { timeout: 2_000 },
        );
        await page
          .getByRole("banner")
          .getByRole("link", { name: "Diese Seite auf Deutsch" })
          .click();
        await response;
      }).toPass();

      await expect(page).toHaveURL(/\/de$/);
      await expect(
        page.getByRole("heading", { name: "Einfache, transparente Preise" }),
      ).toBeInViewport();

      await page.goto("/sign-in");
      await expect(
        page.getByRole("heading", { level: 1, name: "Anmelden" }),
      ).toBeVisible();

      // The way back leads to the German homepage, not to /.
      await page.getByRole("link", { name: "Zurück zur Startseite" }).click();
      await expect(page).toHaveURL(/\/de$/);
    });
  });
});

// The navbar remounts when / and /de swap layouts. A signed-in user must keep
// the Dashboard link through the switch, never see Sign in flash for a frame.
test.describe("the homepage switch, signed in", () => {
  test("keeps the Dashboard link and never shows Sign in", async ({ page }) => {
    const banner = page.getByRole("banner");
    await page.goto("/");
    await expect(banner.getByRole("link", { name: "Dashboard" })).toBeVisible();

    // A flash lasts a few frames, which a retrying assertion would miss: the
    // page itself notes whether a sign-in link was ever visible in the header.
    // The link is always in the markup (hidden by `visibility`), so a change
    // of class counts, and `visibilityProperty` makes the check see it.
    await page.evaluate(() => {
      const flags = window as unknown as { sawSignIn: boolean };
      flags.sawSignIn = false;
      new MutationObserver(() => {
        const links = document.querySelectorAll('header a[href="/sign-in"]');
        if (
          Array.from(links).some((link) =>
            link.checkVisibility({ visibilityProperty: true }),
          )
        ) {
          flags.sawSignIn = true;
        }
      }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class"],
      });
    });

    await expect(async () => {
      await banner
        .getByRole("link", { name: "Diese Seite auf Deutsch" })
        .click();
      await expect(page).toHaveURL(/\/de$/, { timeout: 1_000 });
    }).toPass();

    await expect(banner.getByRole("link", { name: "Dashboard" })).toBeVisible();
    expect(
      await page.evaluate(
        () => (window as unknown as { sawSignIn: boolean }).sawSignIn,
      ),
    ).toBe(false);
  });
});

// The page is static and learns of the session after mount. The language link
// must not move when the answer arrives and the guest buttons give way to
// Dashboard.
test.describe("the navbar, signed in", () => {
  test("the language link keeps its place when the session answer arrives", async ({
    page,
  }) => {
    const answer = Promise.withResolvers<void>();
    await page.route("**/api/auth/session", async (route) => {
      await answer.promise;
      await route.continue();
    });
    const asked = page.waitForRequest("**/api/auth/session");
    await page.goto("/");
    await asked;
    // A web font that arrives late moves text, and with it the box.
    await page.evaluate(() => document.fonts.ready);

    const banner = page.getByRole("banner");
    const language = banner.getByRole("link", {
      name: "Diese Seite auf Deutsch",
    });
    const before = await language.boundingBox();

    answer.resolve();
    await expect(banner.getByRole("link", { name: "Dashboard" })).toBeVisible();
    const after = await language.boundingBox();

    expect(before).not.toBeNull();
    expect(after).toEqual(before);
  });
});

// Without a chosen language, the auth pages follow the browser's.
test.describe("the auth pages", () => {
  test.use({ storageState: SIGNED_OUT });

  test.describe("for a German browser", () => {
    test.use({ locale: "de-DE" });

    test("/sign-in is German", async ({ page }) => {
      await page.goto("/sign-in");

      await expect(
        page.getByRole("heading", { level: 1, name: "Anmelden" }),
      ).toBeVisible();
      await expect(page.getByLabel("Passwort", { exact: true })).toBeVisible();
    });
  });

  test("/sign-in is English for an English browser", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in" }),
    ).toBeVisible();
  });
});

// The language chosen in the user menu is a cookie of its own: it survives a
// reload, a sign-out and the next sign-in.
test.describe("the language switch", () => {
  test.use({ storageState: SIGNED_OUT });

  test("German stays after a reload, a sign-out and a sign-in", async ({
    page,
  }) => {
    await signInThroughForm(page);
    await expect(page).toHaveURL(/\/dashboard$/);

    const userMenu = page.getByRole("button", {
      name: new RegExp(requireE2eUserEmail()),
    });
    // The first click can land before React has hydrated the menu.
    await expect(async () => {
      await userMenu.click();
      await expect(page.getByRole("menu")).toBeVisible({ timeout: 1_000 });
    }).toPass();
    const german = page.getByRole("menuitemradio", { name: "Deutsch" });
    await german.click();
    // The menu stays open while the switch runs, and shows the new language.
    await expect(german).toBeChecked();
    // The document is German too: the menu, in a portal outside the page's
    // wrapper, is read as German (useDocumentLang).
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    expect(
      await page
        .getByRole("menu")
        .evaluate((menu) => menu.closest("[lang]")?.getAttribute("lang")),
    ).toBe("de");
    await page.keyboard.press("Escape");

    // The heading of the sidebar's types, in the shell's words.
    const types = page.getByRole("complementary").getByText("Typen", {
      exact: true,
    });
    await expect(types).toBeVisible();

    await page.reload();
    await expect(types).toBeVisible();

    await signOutThroughMenu(page, { trigger: userMenu, item: "Abmelden" });
    // The homepage in German, not the English one.
    await expect(page).toHaveURL(/\/de$/);

    await page.goto("/sign-in");
    await page
      .getByLabel("E-Mail", { exact: true })
      .fill(requireE2eUserEmail());
    await page.getByLabel("Passwort", { exact: true }).fill(E2E_USER_PASSWORD);
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(types).toBeVisible();
  });
});

async function openUserMenu(page: Page): Promise<void> {
  // The first click can land before React has hydrated the menu.
  await expect(async () => {
    await page.getByRole("button", { name: /@/ }).click();
    await expect(page.getByRole("menu")).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

// A layout stays mounted and keeps its messages, so a choice made anywhere else
// has to reach it, or the next page is German inside an English frame.
test.describe("a language chosen elsewhere", () => {
  test.use({ storageState: SIGNED_OUT });

  test("reaches the other tab, and what is typed there stays", async ({
    page,
    context,
  }) => {
    await signInFreshUser(page, "free");
    const other = await context.newPage();
    await other.goto("/items/notes");
    const dialog = other.getByRole("dialog");
    await expect(async () => {
      await other.getByRole("button", { name: "New Note" }).click();
      await expect(dialog).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await dialog.getByLabel("Title", { exact: true }).fill("Halb getippt");

    await openUserMenu(page);
    await page.getByRole("menuitemradio", { name: "Deutsch" }).click();

    await expect(other.locator("html")).toHaveAttribute("lang", "de");
    await expect(dialog.getByLabel("Titel", { exact: true })).toHaveValue(
      "Halb getippt",
    );
  });

  // The cookie is written German, then English; the script of the German choice
  // runs last. Both tabs have to end in the language of the cookie.
  test("two choices at once end in the language of the cookie", async ({
    page,
    context,
  }) => {
    await signInFreshUser(page, "free");
    const other = await context.newPage();
    await other.goto("/items/notes");

    const release = Promise.withResolvers<void>();
    const stored = Promise.withResolvers<void>();
    await page.route("**/dashboard", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      // The fetch stores the cookie; the held answer must not write it again.
      const answer = await route.fetch();
      const headers = answer.headers();
      delete headers["set-cookie"];
      stored.resolve();
      await release.promise;
      await route.fulfill({ response: answer, headers });
    });
    await openUserMenu(page);
    await page.getByRole("menuitemradio", { name: "Deutsch" }).click();
    await stored.promise;
    await expect(page.getByText("Switching…")).toBeVisible();

    // The other tab is German after a reload, before it was told anything.
    await other.reload();
    await expect(other.locator("html")).toHaveAttribute("lang", "de");
    await openUserMenu(other);
    await other.getByRole("menuitemradio", { name: "English" }).click();
    await expect(other.locator("html")).toHaveAttribute("lang", "en");
    release.resolve();
    // The German answer has landed and its script has run: only now is the
    // language of this tab the one under test.
    await expect(page.getByText(/^(Switching|Wird umgestellt)/)).toBeHidden();

    for (const tab of [page, other]) {
      await expect(tab.locator("html")).toHaveAttribute("lang", "en");
      // The open menu hides the rest of the page from the roles.
      await tab.keyboard.press("Escape");
      await expect(
        tab.getByRole("complementary").getByText("Types", { exact: true }),
      ).toBeVisible();
    }
    await page
      .getByRole("complementary")
      .getByRole("link", { name: /^Notes/ })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Notes" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  // Its HTML has the old language already, and no script hears the message.
  test("reaches a tab that was still loading", async ({ page, context }) => {
    await signInFreshUser(page, "free");
    const other = await context.newPage();
    const scripts = Promise.withResolvers<void>();
    await other.route("**/_next/static/**/*.js*", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    await other.goto("/items/notes", { waitUntil: "commit" });
    await expect(other.getByText("New Note").first()).toBeVisible();

    await openUserMenu(page);
    await page.getByRole("menuitemradio", { name: "Deutsch" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "de");

    scripts.resolve();
    await expect(other.locator("html")).toHaveAttribute("lang", "de");
    await expect(other.getByText("Neu: Notiz").first()).toBeVisible();
  });

  test.describe("in the same tab", () => {
    test.use({ locale: "en-US" });

    test("reaches a sign-in page that Back brings back", async ({ page }) => {
      await page.goto("/sign-in");
      await page.getByRole("link", { name: "Back to home" }).click();
      await expect(page).toHaveURL(/\/$/);
      const remembered = page.waitForResponse((answer) =>
        answer.url().endsWith("/api/locale"),
      );
      await page
        .getByRole("banner")
        .getByRole("link", { name: "Diese Seite auf Deutsch" })
        .click();
      await remembered;
      await expect(page).toHaveURL(/\/de$/);

      await page.goBack();
      await expect(page).toHaveURL(/\/$/);
      await page.goBack();
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(
        page.getByRole("heading", { level: 1, name: "Anmelden" }),
      ).toBeVisible();
      await expect(page.getByLabel("Passwort", { exact: true })).toBeVisible();
    });
  });
});
