import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A catch around a Server Action asks lib/errors/thrown-code.ts first, or a tab
// left open over a deploy reads "try again" for ever (ADR 0044). A scan of the
// text: it finds a browser file that imports an action and has a catch, and
// does not see which call the catch belongs to, nor a second catch in a file
// that asks once.
const IMPORTS_ACTION = /from "@\/features\/[\w-]+\/(?:_internal\/)?actions\//;
const HAS_CATCH = /\bcatch\s*[({]/;
const USES_HELPER = /\b(?:thrownCode|toastThrown|isOutdatedPageError)\(/;

// They get the action as a parameter, so no import gives them away.
const WRAPPERS = [
  "src/components/common/hooks/dialogs/use-submit-dialog.ts",
  "src/features/ai/_internal/components/hooks/use-ai-suggestion.ts",
  "src/features/auth/_internal/components/finish-email-link.ts",
  "src/features/billing/_internal/components/hooks/use-billing-redirect.ts",
  "src/features/import-export/_internal/components/run-import.ts",
  "src/features/items/_internal/components/form/call-action.ts",
  "src/features/items/_internal/components/hooks/use-optimistic-toggle.ts",
];

const EXCEPTIONS: Record<string, string> = {
  "src/features/auth/components/hooks/use-sign-out.ts":
    "asks the server whether the session is gone; its text names the reload",
  "src/features/billing/_internal/components/hooks/use-checkout-return.ts":
    "runs on a page that was just loaded; its text is not a failure",
};

function browserFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return browserFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name)
      ? [path]
      : [];
  });
}

const read = (path: string) => readFileSync(path, "utf8");

describe("the catch around a Server Action", () => {
  const callers = [
    ...browserFiles("src/features").filter((path) =>
      path.includes("/components/"),
    ),
    ...browserFiles("src/app").filter((path) => path.includes("/_components/")),
  ].filter((path) => {
    const text = read(path);
    return IMPORTS_ACTION.test(text) && HAS_CATCH.test(text);
  });

  it("tells an outdated page from a failure in every caller", () => {
    const missing = [...new Set([...callers, ...WRAPPERS])].filter(
      (path) => !(path in EXCEPTIONS) && !USES_HELPER.test(read(path)),
    );
    expect(callers.length).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });

  it("has no exception that is no longer one", () => {
    const stale = Object.keys(EXCEPTIONS).filter(
      (path) => !callers.includes(path) || USES_HELPER.test(read(path)),
    );
    expect(stale).toEqual([]);
  });
});
