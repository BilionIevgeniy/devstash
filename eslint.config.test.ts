import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

import {
  DOMAIN_IMPURE_GLOBALS,
  IMPURE_DOMAIN_MESSAGE,
  DISABLED_WAIT_MESSAGE,
  LOST_FOCUS_MARK_MESSAGE,
  NO_TSX_IN_HOOKS_MESSAGE,
  RAW_TEXT_IN_SCHEMA_MESSAGE,
  THROWING_CHUNK_MESSAGE,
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

describe("a focus ring", () => {
  const file = "src/features/items/components/Probe.tsx";
  const classes = (value: string) =>
    lint(file, `export const PROBE = ${value};\n`);

  it.each([
    ["outline-none", '"p-2 outline-none focus-visible:ring-2"'],
    ["a prefixed outline-none", '"focus:ring-2 focus:outline-none"'],
    ["a bare outline-hidden", '"outline-hidden focus-visible:ring-3"'],
    [
      "outline-none on a frame",
      '"outline-none has-[textarea:focus-visible]:ring-3"',
    ],
    ["outline-none within", '"outline-none focus-within:ring-2"'],
    [
      "outline-none under a condition",
      '"has-[a:focus-visible]:outline-none has-[a:focus-visible]:ring-3"',
    ],
    ["a menu item's outline-hidden", '"outline-hidden focus:bg-accent"'],
    [
      "a palette item's outline-hidden",
      '"outline-hidden data-selected:bg-muted"',
    ],
    ["outline-none over two lines", "`outline-none\n focus-visible:ring-2`"],
    [
      "outline-none in a template",
      "`outline-none focus-visible:ring-2 ${String(1)}`",
    ],
  ])("refuses %s beside it", async (_what, value) => {
    expect(await classes(value)).toEqual([
      { rule: "no-restricted-syntax", message: LOST_FOCUS_MARK_MESSAGE },
    ]);
  });

  it.each([
    [
      "the outline of forced colors",
      '"focus-visible:outline-hidden focus-visible:ring-2"',
    ],
    ["a target of the script alone", '"text-sm outline-none"'],
    ["a ring taken away", '"outline-none focus-visible:ring-0"'],
    ["a ring that is no focus mark", '"outline-none ring-1 ring-border"'],
    [
      "a mark on a pseudo-element",
      '"outline-none focus-visible:after:outline-hidden focus-visible:after:ring-2"',
    ],
  ])("allows %s", async (_what, value) => {
    expect(await classes(value)).toEqual([]);
  });
});

describe("a lazy part whose failed chunk would be thrown at the page", () => {
  const FILE = "src/features/search/components/GuardProbe.tsx";

  it.each([
    [
      "a bare dynamic()",
      'import dynamic from "next/dynamic";\nexport const Probe = dynamic(() => import("./probe"));',
    ],
    [
      "next/dynamic under another name",
      'import lazily from "next/dynamic";\nexport const Probe = lazily;',
    ],
    [
      "next/dynamic as a named import",
      'import { default as lazily } from "next/dynamic";\nexport const Probe = lazily;',
    ],
    [
      "next/dynamic as a namespace",
      'import * as lazily from "next/dynamic";\nexport const Probe = lazily;',
    ],
    [
      "an import() outside the dynamic() call",
      'import dynamic from "next/dynamic";\nimport { recoverable } from "@/components/common/lazy/recoverable";\nimport { PaletteRecovery } from "@/features/search/_internal/components/PaletteRecovery";\nconst load = () => import("./probe").then((mod) => mod.Probe);\nexport const Probe = dynamic(recoverable("palette", load, PaletteRecovery));',
    ],
    [
      "lazy of React",
      'import { lazy } from "react";\nexport const Probe = lazy;',
    ],
  ])("refuses %s", async (_what, code) => {
    expect(await lint(FILE, code)).toEqual([
      { rule: "no-restricted-syntax", message: THROWING_CHUNK_MESSAGE },
    ]);
  });

  it("allows dynamic() with a recoverable loader", async () => {
    const code = [
      'import dynamic from "next/dynamic";',
      'import { recoverable } from "@/components/common/lazy/recoverable";',
      'import { PaletteRecovery } from "@/features/search/_internal/components/PaletteRecovery";',
      'export const Probe = dynamic(recoverable("palette", () => import("./probe").then((mod) => mod.Probe), PaletteRecovery));',
    ].join("\n");
    expect(await lint(FILE, code)).toEqual([]);
  });
});

describe("a button that is disabled while it waits", () => {
  const FILE = "src/features/search/components/GuardProbe.tsx";
  const button = (attribute: string, tag = "Button") =>
    lint(
      FILE,
      `import { Button } from "@/components/ui/button";\nimport { AlertDialogAction } from "@/components/ui/alert-dialog";\nexport const parts = [Button, AlertDialogAction];\nexport function Probe({ isPending, canSave, state }: { isPending: boolean; canSave: boolean; state: { leaving: boolean } }) {\n  return <${tag} title={String([isPending, canSave, state])} ${attribute} />;\n}\n`,
    );

  it.each([
    ["alone", "disabled={isPending}"],
    ["beside a condition", "disabled={isPending || !canSave}"],
    ["as a member", "disabled={state.leaving}"],
  ])("refuses the wait %s", async (_what, attribute) => {
    expect(await button(attribute)).toEqual([
      { rule: "no-restricted-syntax", message: DISABLED_WAIT_MESSAGE },
    ]);
  });

  it("refuses it on the action of an alert dialog", async () => {
    expect(await button("disabled={isPending}", "AlertDialogAction")).toEqual([
      { rule: "no-restricted-syntax", message: DISABLED_WAIT_MESSAGE },
    ]);
  });

  it.each([
    ["pending", "pending={isPending}"],
    ["what is not available", "disabled={!canSave}"],
  ])("allows %s", async (_what, attribute) => {
    expect(await button(attribute)).toEqual([]);
  });
});

// The primitives came with English words of their own (the X of a dialog).
describe("literal text in components/ui", () => {
  const probe = (text: string) =>
    `import { useTranslations } from "next-intl";\nexport function Probe() {\n  const t = useTranslations("common.actions");\n  return <span title={t("close")}>${text}</span>;\n}\n`;
  const rules = async (file: string, text: string) =>
    (await lint(`src/components/ui/${file}`, probe(text))).map(
      ({ rule }) => rule,
    );

  it("is refused, and a message is not", async () => {
    expect(await rules("probe.tsx", "Close")).toContain(
      "i18next/no-literal-string",
    );
    expect(await rules("probe.tsx", '{t("close")}')).toEqual([]);
  });

  it("is demo content in a story", async () => {
    expect(await rules("probe.stories.tsx", "Close")).toEqual([]);
  });
});
