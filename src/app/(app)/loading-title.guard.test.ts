import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// While a page loads its own title is not there yet, and without one Next's
// route announcer speaks the page the user left (LoadingTitle). A scan of the
// text: every loading state has a title, and the one of a page named by
// titleOf() is that page's. The names that come with the data are in
// e2e/titles.spec.ts.
const APP = "src/app/(app)";

const files = globSync("**/loading.tsx", { cwd: APP }).sort();

/** The key of the page beside the file, when titleOf() names it. */
function pageTitleKey(file: string): string | undefined {
  const page = join(APP, dirname(file), "page.tsx");
  if (!existsSync(page)) return undefined;
  const match = /titleOf\("([^"]+)"\)/.exec(readFileSync(page, "utf8"));
  return match ? `${match[1]}.title` : undefined;
}

describe("the loading states of the app", () => {
  it("are found, and so are the pages that titleOf() names", () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter(pageTitleKey).length).toBeGreaterThan(6);
  });

  it.each(files)("%s names its page", (file) => {
    const text = readFileSync(join(APP, file), "utf8");
    const key = pageTitleKey(file);
    expect(text).toContain(
      key ? `<LoadingTitle message="${key}" />` : "<LoadingTitle ",
    );
  });
});
