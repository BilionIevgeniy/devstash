import { expect, test } from "./support/test";
import { itemLink, openCreateDialog, uniqueTitle } from "./support/items";
import { waitForAnswers } from "./support/network";

// Parts with a chunk of their own, when it does not load. The dom tests fake
// the import; only the production build shows that a failed chunk stays in its
// place and that the bundler asks for it again.
const CHUNKS = "**/_next/static/**/*.js";

test("a preview whose code does not load keeps the note, and Try again brings it", async ({
  page,
}) => {
  const dialog = await openCreateDialog(page, "/items/notes", "Note");
  const content = dialog.getByRole("textbox", { name: "Content", exact: true });
  await content.fill("# Release plan");
  await page.route(CHUNKS, (route) => route.abort());

  await dialog.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = dialog.getByRole("tabpanel", { name: "Preview" });
  await expect(preview.getByRole("alert")).toContainText(
    "The preview couldn't load",
  );
  await expect(preview.getByText("# Release plan")).toBeVisible();
  await dialog.getByRole("tab", { name: "Write", exact: true }).click();
  await expect(content).toHaveValue("# Release plan");

  await dialog.getByRole("tab", { name: "Preview", exact: true }).click();
  await expect(preview.getByRole("alert")).toBeVisible();
  await page.unroute(CHUNKS);
  await preview.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    preview.getByRole("heading", { name: "Release plan", exact: true }),
  ).toBeVisible();
});

// The palette loads its chunk on every page, whether or not it is opened. The
// chunks the page's HTML names are served and those asked for later are not:
// the palette's is one of them.
test("a palette whose code does not load leaves the page alone, and Try again opens it", async ({
  page,
}) => {
  const named = new Set<string>();
  await page.route("**/dashboard", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    for (const [path] of html.matchAll(/\/_next\/static\/[\w./~-]+\.js/g))
      named.add(path);
    await route.fulfill({ response, body: html });
  });
  await page.route(CHUNKS, (route) =>
    named.has(new URL(route.request().url()).pathname)
      ? route.continue()
      : route.abort(),
  );
  await page.goto("/dashboard");
  await waitForAnswers(page);

  const palette = page.getByRole("dialog", { name: "Search", exact: true });
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(palette).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await expect(palette.getByRole("alert")).toContainText(
    "Search couldn't load",
  );
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Dashboard",
      includeHidden: true,
    }),
  ).toBeVisible();

  await page.unroute(CHUNKS);
  await palette.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(palette.getByRole("combobox")).toBeFocused();
});

// The server sends the preview of an item's page finished; without its chunk
// the text must still be there to read.
test("a note's page stays readable when the preview's code does not load", async ({
  page,
}) => {
  const title = uniqueTitle("Readable note");
  const dialog = await openCreateDialog(page, "/items/notes", "Note");
  await dialog.getByLabel("Title", { exact: true }).fill(title);
  await dialog
    .getByRole("textbox", { name: "Content", exact: true })
    .fill("# Release plan");
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  const href = await itemLink(page, title).getAttribute("href");

  // The chunk of the preview is the script the page preloads in its body.
  await page.route(`**${href}`, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.slice(html.indexOf("<body"));
    const preloads = [
      ...body.matchAll(/<link rel="preload" href="([^"]+\.js)" as="script"/g),
    ].map(([, path]) => path);
    expect(preloads).toHaveLength(1);
    await page.route(`**${preloads[0]}`, (chunk) => chunk.abort());
    await route.fulfill({ response, body: html });
  });
  await page.goto(href!);

  // In the main part: Next announces routes in an alert of its own.
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "The preview couldn't load",
  );
  await expect(page.getByText("# Release plan")).toBeVisible();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
});
