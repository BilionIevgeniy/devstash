import { E2E_COMMIT } from "../scripts/e2e-server-env";
import { itemHeading, openCreateDialog, uniqueTitle } from "./support/items";
import { expect, test } from "./support/test";

// What a deploy leaves behind (ADR 0044): the route the check of the live site
// asks, and a tab of the version before.

test("the health route names its commit and the database, and is never cached", async ({
  request,
}) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("private, no-store");
  expect(await response.json()).toMatchObject({
    version: E2E_COMMIT,
    database: "ok",
    rateLimit: "ok",
  });
});

test("a tab from before a deploy says to reload, and keeps the text", async ({
  page,
}) => {
  const dialog = await openCreateDialog(page, "/items/snippets", "Snippet");
  const title = uniqueTitle("Old tab");
  await dialog.getByLabel("Title", { exact: true }).fill(title);

  // An id of another build: the real server refuses it, as after a deploy.
  await page.route("**/items/snippets", (route) => {
    const headers = route.request().headers();
    if (!headers["next-action"]) return route.fallback();
    return route.continue({
      headers: { ...headers, "next-action": `40${"0".repeat(40)}` },
    });
  });
  await dialog.getByRole("button", { name: "Create", exact: true }).click();

  await expect(
    page.getByText("DevStash was updated while this page was open."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close notification" }).click();
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(title);

  await page.unroute("**/items/snippets");
  await page.reload();
  await expect(itemHeading(page, title)).toHaveCount(0);
});
