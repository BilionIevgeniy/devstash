import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import {
  itemHeading,
  itemLink,
  openCreateDialog,
  uniqueTitle,
} from "./support/items";

const TSX = [
  'import { useState } from "react";',
  "",
  "export function Counter() {",
  "  const [count, setCount] = useState(0);",
  "  return <button onClick={() => setCount(count + 1)}>{count}</button>;",
  "}",
].join("\n");

// Longer than the waits of Monaco before it asks a worker: 300 ms for a hover,
// 350 ms for the symbols, 500 ms after the last key for the checks.
const MONACO_WAITS_MS = 1_500;

const editorOf = (page: Page) =>
  page
    .getByRole("dialog")
    .getByRole("textbox", { name: "Content", exact: true });

async function createTsxSnippet(page: Page, title: string): Promise<void> {
  const dialog = await openCreateDialog(page, "/items/snippets", "Snippet");
  await dialog.getByLabel("Title", { exact: true }).fill(title);
  await dialog.getByRole("combobox", { name: "Language", exact: true }).click();
  await page.getByRole("combobox", { name: "Search languages" }).fill("tsx");
  await page.getByRole("option", { name: "TypeScript", exact: true }).click();
  await editorOf(page).focus();
  // One insertion: typed keys would get Monaco's closing brackets as well.
  await page.keyboard.insertText(TSX);
  await dialog.getByRole("button", { name: "Create", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(itemHeading(page, title)).toBeVisible();
}

// The most markers Monaco has set on the page at any time from now on.
function countMarkers(page: Page): Promise<number> {
  return page.evaluate(async (ms) => {
    interface Marker {
      message: string;
    }
    const { editor } = (
      window as unknown as {
        monaco: { editor: { getModelMarkers(filter: object): Marker[] } };
      }
    ).monaco;
    let most = 0;
    const until = performance.now() + ms;
    while (performance.now() < until) {
      most = Math.max(most, editor.getModelMarkers({}).length);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return most;
  }, MONACO_WAITS_MS);
}

// An item is a fragment, not a project (spec 46): valid JSX was underlined in
// the edit form and greyed out in the read view, and reading a snippet loaded
// the TypeScript worker of 6.9 MB.
test("a TSX snippet is shown and edited without false errors", async ({
  page,
}) => {
  const title = uniqueTitle("TSX snippet");
  await createTsxSnippet(page, title);
  // A new document, so no worker of the create form is left.
  await page.reload();
  const typescriptWorkers: string[] = [];
  page.on("request", (request) => {
    if (/\/assets\/ts\.worker-/.test(request.url()))
      typescriptWorkers.push(request.url());
  });

  await itemLink(page, title).click();
  const drawer = page.getByRole("dialog", { name: title, exact: true });
  const word = drawer.getByText("setCount", { exact: true }).first();
  await word.hover();
  await word.click();
  // Copying: the key alone makes Monaco look for the definition of the word
  // under the pointer. Control: this browser profile says it is on Windows.
  await word.hover();
  await page.keyboard.press("Control+c");
  expect(await countMarkers(page)).toBe(0);
  expect(typescriptWorkers).toEqual([]);

  await drawer.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
  // A click, not focus(): it waits until the new editor has its width, before
  // which its lines are wrapped and "End" stops in the middle of one.
  await page.getByRole("dialog").getByText('"react"', { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("con");
  // The browser's own names are the worker's to suggest: it runs and has read
  // the text. By label: Monaco gives the rows another role on Windows.
  await expect(page.getByLabel(/^console, /)).toBeVisible();
  expect(typescriptWorkers).not.toEqual([]);
  expect(await countMarkers(page)).toBe(0);
});
