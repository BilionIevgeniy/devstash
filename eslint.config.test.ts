import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

import {
  DOMAIN_IMPURE_GLOBALS,
  IMPURE_DOMAIN_MESSAGE,
  NO_TSX_IN_HOOKS_MESSAGE,
  RAW_TEXT_IN_SCHEMA_MESSAGE,
} from "./eslint.config.mjs";

// The guards of eslint.config.mjs that are a glob over a folder: a glob that
// matches nothing fails silently, so each guard is linted on fixture text at a
// path under its target, once with a violation and once with an allowed case.
// The paths need not exist. The type-aware rules are off (a file not on disk
// has no program) and so is import/no-cycle, which reads the files it imports.
const eslint = new ESLint({
  cwd: import.meta.dirname,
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

interface Report {
  rule: string;
  message: string;
}

async function lint(filePath: string, code: string): Promise<Report[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => ({
    rule: message.ruleId ?? "fatal",
    message: message.message,
  }));
}

const DOMAIN_ZONE_MESSAGE =
  "Domain files are pure: import only other domain files, types.ts and lib/utils";
const PACKAGE_MESSAGE =
  "Domain files are pure: no package imports (framework, zod, SDK or node:*).";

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

    it("refuse a package, a dynamic import of one, and Prisma", async () => {
      const reports = await lint(
        file,
        [
          'import { z } from "zod";',
          'import { prisma } from "@/lib/postgres/prisma";',
          "",
          "export const probe = [z, prisma];",
          'export const later = () => import("zod");',
          "",
        ].join("\n"),
      );
      expect(reports).toEqual(
        expect.arrayContaining([
          {
            rule: "no-restricted-imports",
            message: expect.stringContaining(PACKAGE_MESSAGE),
          },
          { rule: "no-restricted-syntax", message: PACKAGE_MESSAGE },
          {
            rule: "import/no-restricted-paths",
            message: expect.stringContaining(DOMAIN_ZONE_MESSAGE),
          },
        ]),
      );
    });

    it("refuse the clock and randomness", async () => {
      const reports = await lint(
        file,
        [
          "export const now = () => Date.now();",
          "export const stamp = () => Date();",
          "export const today = () => new Date();",
          "export const roll = () => Math.random();",
          "",
        ].join("\n"),
      );
      expect(reports).toEqual(
        Array(4).fill({
          rule: "no-restricted-syntax",
          message: IMPURE_DOMAIN_MESSAGE,
        }),
      );
    });

    it.each(DOMAIN_IMPURE_GLOBALS)("refuse the global %s", async (name) => {
      const reports = await lint(file, `export const probe = () => ${name};\n`);
      expect(reports).toEqual([
        {
          rule: "no-restricted-globals",
          message: expect.stringContaining(IMPURE_DOMAIN_MESSAGE),
        },
      ]);
    });

    it("refuse a destructured global", async () => {
      const reports = await lint(file, "export const { env } = process;\n");
      expect(reports.map((report) => report.rule)).toEqual([
        "no-restricted-globals",
      ]);
    });

    it("allow a passed-in date, its types and its other domain files", async () => {
      const reports = await lint(
        file,
        [
          ...allowed,
          "",
          "export const day = (now: Date) => new Date(now.getTime()).getDay();",
          uses,
          "",
        ].join("\n"),
      );
      expect(reports).toEqual([]);
    });
  },
);

const HOOK_FOLDERS = [
  "src/features/items/components/hooks",
  "src/features/items/_internal/components/hooks",
  "src/components/common/hooks",
  "src/app/(app)/_components/hooks",
  "src/app/(app)/items/_components/lists/hooks",
];

describe.each(HOOK_FOLDERS)("hooks in %s", (folder) => {
  const file = `${folder}/use-guard-probe.ts`;

  it("refuse a component", async () => {
    const reports = await lint(
      file,
      'import { CopyButton } from "@/components/common/CopyButton";\n\nexport const useProbe = () => CopyButton;\n',
    );
    expect(reports).toEqual([
      {
        rule: "import/no-restricted-paths",
        message: expect.stringContaining(NO_TSX_IN_HOOKS_MESSAGE.slice(0, -1)),
      },
    ]);
  });

  it("allow another hook", async () => {
    const reports = await lint(
      file,
      'import { useErrorText } from "@/components/common/hooks/use-error-text";\n\nexport const useProbe = () => useErrorText();\n',
    );
    expect(reports).toEqual([]);
  });
});

describe.each(["src/features/items", "src/features/items/_internal"])(
  "schemas in %s",
  (folder) => {
    const file = `${folder}/schemas.ts`;

    it.each([
      ["z.string", "z.string().trim()"],
      ["z.string over two lines", "z\n  .string()"],
      ["z.coerce.string", "z.coerce.string()"],
    ])("refuse %s", async (_what, schema) => {
      const reports = await lint(
        file,
        `import { z } from "zod";\n\nexport const probe = ${schema};\n`,
      );
      expect(reports).toEqual([
        { rule: "no-restricted-syntax", message: RAW_TEXT_IN_SCHEMA_MESSAGE },
      ]);
    });

    it("allow a text that says whether it is stored", async () => {
      const reports = await lint(
        file,
        'import { storedText, unstoredText } from "@/lib/stored-text";\n\nexport const probe = [storedText("titleRequired").trim(), unstoredText()];\n',
      );
      expect(reports).toEqual([]);
    });
  },
);
