import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { icuArguments } from "../../test/icu-arguments";

function packageJson(path: string) {
  return JSON.parse(readFileSync(path, "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

const PARSER = "@formatjs/icu-messageformat-parser";

describe("icuArguments", () => {
  it("reads branches as messages and leaves quoted braces alone", () => {
    expect(
      icuArguments("'{'x'}' {kind, select, a {<b>{n, number}</b>} other {w}}"),
    ).toEqual([
      { name: "kind", format: "select", branches: ["a", "other"] },
      { name: "b", format: "tag", branches: [] },
      { name: "n", format: "number", branches: [] },
    ]);
  });

  // Another version would read the messages in another way than the app.
  it("uses the parser next-intl formats with", () => {
    expect(packageJson("package.json").devDependencies?.[PARSER]).toBe(
      packageJson("node_modules/intl-messageformat/package.json")
        .dependencies?.[PARSER],
    );
  });
});
