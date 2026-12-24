import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

// The guards of eslint.config.mjs that are a glob over a folder: a glob that
// matches nothing fails silently, so each guard is linted on fixture text at a
// path under its target, once with a violation and once with an allowed case.
// The paths need not exist. The type-aware rules are off (a file not on disk
// has no program) and so is import/no-cycle, which reads the files it imports.
const eslint = new ESLint({
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
    rules: {
      "@typescript-eslint/no-deprecated": "off",
      "@typescript-eslint/no-floating-promises": "off",
      "better-tailwindcss/enforce-canonical-classes": "off",
      "import/no-cycle": "off",
    },
  },
});

async function rulesFor(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId ?? "fatal");
}

// Each folder with what a domain file there may import: its feature's types
// and another domain file of the same feature.
const DOMAIN_FOLDERS = [
  {
    folder: "src/features/items/domain",
    allowed: [
      'import type { DashboardItem } from "@/features/items/types";',
      'import { toRowFields } from "@/features/items/domain/row-fields";',
    ],
    uses: "export const probe = (item: DashboardItem) => toRowFields(item);",
  },
  {
    folder: "src/features/editor/_internal/domain",
    allowed: [
      'import type { EditorHandle } from "@/features/editor/types";',
      'import { EDITOR_THEMES } from "@/features/editor/_internal/domain/preferences";',
    ],
    uses: "export const probe = (editor: EditorHandle) => [editor, EDITOR_THEMES];",
  },
];

describe.each(DOMAIN_FOLDERS)(
  "domain files in $folder",
  ({ folder, allowed, uses }) => {
    const file = `${folder}/guard-probe.ts`;

    it("refuse a package and Prisma", async () => {
      const rules = await rulesFor(
        file,
        'import { z } from "zod";\nimport { prisma } from "@/lib/postgres/prisma";\n\nexport const probe = [z, prisma];\n',
      );
      expect(rules).toContain("no-restricted-imports");
      expect(rules).toContain("import/no-restricted-paths");
    });

    it("refuse the clock, randomness, env and I/O", async () => {
      const rules = await rulesFor(
        file,
        [
          "export const now = () => Date.now();",
          "export const today = () => new Date();",
          "export const roll = () => Math.random();",
          "export const url = () => process.env.APP_URL;",
          'export const load = () => fetch("/api");',
          "export const { env } = process;",
          "",
        ].join("\n"),
      );
      expect(
        rules.filter((rule) => rule === "no-restricted-syntax"),
      ).toHaveLength(3);
      expect(
        rules.filter((rule) => rule === "no-restricted-globals"),
      ).toHaveLength(3);
    });

    it("allow a passed-in date, its types and its other domain files", async () => {
      const rules = await rulesFor(
        file,
        [
          ...allowed,
          "",
          "export const day = (now: Date) => new Date(now.getTime()).getDay();",
          uses,
          "",
        ].join("\n"),
      );
      expect(rules).toEqual([]);
    });
  },
);

const HOOK_FOLDERS = [
  "src/features/items/components/hooks",
  "src/components/common/hooks",
  "src/app/(app)/_components/hooks",
];

describe.each(HOOK_FOLDERS)("hooks in %s", (folder) => {
  const file = `${folder}/use-guard-probe.ts`;

  it("refuse a component", async () => {
    const rules = await rulesFor(
      file,
      'import { CopyButton } from "@/components/common/CopyButton";\n\nexport const useProbe = () => CopyButton;\n',
    );
    expect(rules).toContain("import/no-restricted-paths");
  });

  it("allow another hook", async () => {
    const rules = await rulesFor(
      file,
      'import { useErrorText } from "@/components/common/hooks/use-error-text";\n\nexport const useProbe = () => useErrorText();\n',
    );
    expect(rules).toEqual([]);
  });
});
