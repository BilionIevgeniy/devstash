import { existsSync, readdirSync } from "node:fs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import betterTailwindcss from "eslint-plugin-better-tailwindcss";
import i18next from "eslint-plugin-i18next";

const APP = "./src/app";

// Layer order, lowest to highest (see context/architecture-rules.md):
// i18n < lib and components/ui < features by rank < app.
// A feature may import only features of a lower rank; features of the same rank
// must not import each other. Only folders that exist are listed: a planned
// feature keeps its planned rank in architecture-rules.md and gets a row here in
// the commit that creates its folder.
const FEATURE_RANKS = {
  auth: 1,
  billing: 2,
  "item-types": 3,
  files: 3,
  editor: 3,
  ai: 4,
  items: 5,
  collections: 6,
  search: 7,
  "import-export": 7,
  account: 8,
  "app-shell": 9,
};
const FEATURE_NAMES = Object.keys(FEATURE_RANKS);

const existingFeatures = readdirSync(
  new URL("./src/features", import.meta.url),
  {
    withFileTypes: true,
  },
)
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const unlistedFeatures = existingFeatures.filter(
  (name) => !FEATURE_NAMES.includes(name),
);
const staleFeatures = FEATURE_NAMES.filter(
  (name) => !existingFeatures.includes(name),
);
if (unlistedFeatures.length > 0 || staleFeatures.length > 0) {
  throw new Error(
    "FEATURE_RANKS in eslint.config.mjs is out of sync with src/features " +
      `(no rank: ${unlistedFeatures.join(", ") || "none"}; ` +
      `no folder: ${staleFeatures.join(", ") || "none"})`,
  );
}

// A feature's queries are one file or one folder, never both: a reader finds a
// read in one place (ADR 0017).
const hasPath = (path) => existsSync(new URL(path, import.meta.url));
const mixedQueries = FEATURE_NAMES.flatMap((name) => [
  `./src/features/${name}/queries`,
  `./src/features/${name}/_internal/queries`,
]).filter((path) => hasPath(`${path}.ts`) && hasPath(path));
if (mixedQueries.length > 0) {
  throw new Error(
    `A file and a folder for the same queries (ADR 0017): ${mixedQueries.join(", ")}`,
  );
}

const features = (...names) => names.map((name) => `./src/features/${name}`);

// Every role folder of a feature exists twice: public and under _internal.
const roleFolders = (name, ...roles) =>
  roles.flatMap((role) => [
    `./src/features/${name}/${role}`,
    `./src/features/${name}/_internal/${role}`,
  ]);

const layerZones = [
  {
    // Config and messages only: every layer reads it, it reads none of them
    // (ADR 0023).
    target: "./src/i18n",
    from: ["./src/lib", "./src/components", ...features(...FEATURE_NAMES), APP],
    message:
      "src/i18n holds config and messages only and imports no other layer.",
  },
  {
    target: ["./src/lib", "./src/components"],
    from: [...features(...FEATURE_NAMES), APP],
    message:
      "lib and components/ui are the lowest layer and cannot import features or app.",
  },
  ...FEATURE_NAMES.map((name) => ({
    target: features(name),
    from: [
      ...features(
        ...FEATURE_NAMES.filter(
          (other) =>
            other !== name && FEATURE_RANKS[other] >= FEATURE_RANKS[name],
        ),
      ),
      APP,
    ],
    message: `${name} (rank ${FEATURE_RANKS[name]}) cannot import a feature of the same or a higher rank, or app.`,
  })),
];

// Public API of a feature = everything outside its `_internal/` folder.
// Nothing outside the feature may import from `features/[name]/_internal`.
const internalZones = FEATURE_NAMES.map((name) => ({
  target: [
    APP,
    "./src/lib",
    "./src/components",
    "./src/proxy.ts",
    ...features(...FEATURE_NAMES.filter((other) => other !== name)),
  ],
  from: [`./src/features/${name}/_internal`],
  message: `${name}/_internal is private to the ${name} feature.`,
}));

export const NO_TSX_IN_HOOKS_MESSAGE =
  "Hooks cannot import components (.tsx): a type they share lives in the hook's file or types.ts.";

// Roles inside a feature point one way: domain < schemas and queries < services
// < actions < components. A role may not import a role that sits above it.
const intraFeatureZones = FEATURE_NAMES.flatMap((name) => {
  const dir = `./src/features/${name}`;
  return [
    {
      // A query file may split into a folder of the same name (ADR 0017).
      target: [
        `${dir}/queries.ts`,
        `${dir}/queries`,
        `${dir}/_internal/queries.ts`,
        `${dir}/_internal/queries`,
      ],
      from: roleFolders(name, "services", "actions", "components"),
      message: "queries.ts cannot import services, actions or components.",
    },
    {
      target: [`${dir}/schemas.ts`],
      from: [
        `${dir}/queries.ts`,
        `${dir}/queries`,
        `${dir}/_internal/queries.ts`,
        `${dir}/_internal/queries`,
        ...roleFolders(name, "services", "actions", "components"),
      ],
      message:
        "schemas.ts cannot import queries, services, actions or components.",
    },
    {
      target: roleFolders(name, "services"),
      from: roleFolders(name, "actions", "components"),
      message: "services cannot import actions or components.",
    },
    {
      target: roleFolders(name, "actions"),
      from: roleFolders(name, "components"),
      message: "actions cannot import components.",
    },
    {
      target: roleFolders(name, "components"),
      from: roleFolders(name, "services"),
      message:
        "components cannot import services: read data through queries in a server component or call an action.",
    },
    {
      // A hook feeds components, so it points down to them, never up: a type
      // they share lives in the hook's file or types.ts (ADR 0007).
      target: roleFolders(name, "components/hooks"),
      from: ["./src/**/*.tsx"],
      message: NO_TSX_IN_HOOKS_MESSAGE,
    },
  ];
});

// The same rule for the hooks outside a feature: the shared ones and those of
// a route's _components (ADR 0007).
const hookZone = {
  target: [
    "./src/components/common/hooks",
    "./src/app/**/_components/**/hooks/**/*",
  ],
  from: ["./src/**/*.tsx"],
  message: NO_TSX_IN_HOOKS_MESSAGE,
};

// The domain core is pure: it may only import other domain files, types.ts files
// and lib/utils. Packages are blocked separately with no-restricted-imports below.
// `except` globs are matched against absolute paths, unlike `target` and `from`.
const ROOT = import.meta.dirname;

// A feature's private domain (_internal/domain) is domain code too.
const DOMAIN_FILES = [
  "src/features/*/domain/**/*.{ts,tsx}",
  "src/features/*/_internal/domain/**/*.{ts,tsx}",
];
const DOMAIN_TESTS = [
  "src/features/*/domain/**/*.test.ts",
  "src/features/*/_internal/domain/**/*.test.ts",
];

const domainZone = {
  target: [
    "./src/features/*/domain/**/*",
    "./src/features/*/_internal/domain/**/*",
  ],
  from: ["./src/**/*"],
  except: [
    `${ROOT}/src/features/*/domain/**/*`,
    `${ROOT}/src/features/*/_internal/domain/**/*`,
    `${ROOT}/src/features/*/types.ts`,
    `${ROOT}/src/lib/utils.{ts,tsx}`,
  ],
  message:
    "Domain files are pure: import only other domain files, types.ts and lib/utils.",
};

// Vendor SDKs are reached only through a client in src/lib. Anchored, because a
// bare "stripe" pattern would also match our own wrapper @/lib/vendors/stripe.
const VENDOR_SDKS = {
  regex: "^(resend|stripe|openai)(/|$)|^(@upstash|@aws-sdk|@sentry)/",
  message:
    "Vendor SDKs are used only inside src/lib: call the client from there.",
};

const restrictImports = ({ paths = [], patterns = [] } = {}) => [
  "error",
  { paths, patterns: [...patterns, VENDOR_SDKS] },
];

const NO_PRISMA_MESSAGE =
  "Only queries.ts, services and lib touch Prisma: read through a query or call a service.";

// Reads live in queries.ts, writes in services (ADR 0009). The selectors match
// the names prisma and tx, so a read through tx, which shares a transaction with
// a write, stays in the service.
const NO_READ_IN_SERVICE_MESSAGE =
  "A read goes in the queries; one that returns a secret goes in the _internal queries. Only a read through tx stays in a service.";
const NO_WRITE_IN_QUERIES_MESSAGE =
  "queries.ts only reads: a write, a transaction or raw SQL goes in a service.";
const READ_IN_SERVICE_SELECTORS = [
  "MemberExpression[object.object.name='prisma'][property.name=/^(find|count$|aggregate$|groupBy$)/]",
  "MemberExpression[object.name='prisma'][property.name=/^\\$queryRaw/]",
];
const WRITE_IN_QUERIES_SELECTORS = [
  "MemberExpression[object.object.name=/^(prisma|tx)$/][property.name=/^(create|update|upsert|delete)/]",
  "MemberExpression[object.name='prisma'][property.name=/^\\$(transaction|executeRaw|queryRaw)/]",
];
// A focus ring is a box-shadow, which forced colors (Windows contrast themes)
// take away, as they do a background (the focused item of a menu).
// `outline-none` beside it leaves no mark there, and a bare
// `outline-hidden` draws one that never changes. Read per string: classes split
// over the arguments of cn() are left to the review. A mark drawn by a
// pseudo-element (`after:ring`) has its outline there, so it is not matched.
const LOST_FOCUS_MARK = String.raw`/^(?=[\s\S]*(^|\s)((?!after:|before:)\S*:)?outline-none(\s|$)|[\s\S]*(^|\s)outline-hidden(\s|$))(?=[\s\S]*(^|\s)(?!\S*(after|before):)\S*(focus|data-selected)\S*:(ring(?!-0)|bg-))/`;
export const LOST_FOCUS_MARK_MESSAGE =
  "A ring or a background is not drawn in forced colors: use focus-visible:outline-hidden (or the condition of the mark) instead of outline-none or a bare outline-hidden.";
// A failed chunk of a bare dynamic() or lazy() is thrown at the nearest error
// boundary, which takes the page or an open form with it. The name of the
// default import is fixed, so the ban on the call finds it; a detour on purpose
// (an alias, a re-export) is left to the review.
const THROWING_CHUNK = [
  "CallExpression[callee.name='dynamic']:not([arguments.0.callee.name='recoverable'])",
  // Next preloads the chunk of a server-rendered part only when it finds the
  // import() inside the dynamic() call.
  "CallExpression[callee.name='dynamic'] > CallExpression[callee.name='recoverable']:not(:has(ImportExpression))",
  "ImportDeclaration[source.value='next/dynamic'] > ImportDefaultSpecifier:not([local.name='dynamic'])",
  "ImportDeclaration[source.value='next/dynamic'] > ImportSpecifier",
  "ImportDeclaration[source.value='next/dynamic'] > ImportNamespaceSpecifier",
  "ImportDeclaration[source.value='react'] > ImportSpecifier[imported.name='lazy']",
  "MemberExpression[object.name='React'][property.name='lazy']",
].join(", ");
export const THROWING_CHUNK_MESSAGE =
  'A chunk that fails must stay in its place: dynamic(recoverable("name", () => import("…"), Frame)) with recoverable of @/components/common/lazy/recoverable.';
// A button that waits is `pending`: `disabled` takes the focus from the button
// that was pressed and drops it on the body. Matches the names a wait has in
// this code; one passed on under another name (`disabled={disabled}`) is not seen.
const DISABLED_WAIT =
  "JSXOpeningElement[name.name=/^(Button|AlertDialogAction)$/] > JSXAttribute[name.name='disabled'] Identifier[name=/^(is)?(pending|saving|creating|deleting|loading|copying|sending|busy|leaving)/i]";
export const DISABLED_WAIT_MESSAGE =
  "A button that waits for its request takes pending, which keeps the keyboard focus on it; disabled is for what is not available.";

// Shared building blocks have one home each (ADR 0021). A later block that sets
// no-restricted-syntax replaces the rule for its files, so every block builds
// it through restrictSyntax, which always puts these bans first.
const SHARED_SYNTAX_BANS = [
  ...["Literal[value=%s]", "TemplateElement[value.raw=%s]"].map((node) => ({
    selector: node.replace("%s", LOST_FOCUS_MARK),
    message: LOST_FOCUS_MARK_MESSAGE,
  })),
  { selector: THROWING_CHUNK, message: THROWING_CHUNK_MESSAGE },
  { selector: DISABLED_WAIT, message: DISABLED_WAIT_MESSAGE },
  {
    selector:
      "MemberExpression[computed=true][property.value=0][object.type='MemberExpression'][object.property.name='issues']",
    message:
      "Read the failure of a refused input with firstIssue from @/lib/errors/validation.",
  },
  {
    selector: "Literal[value='Something went wrong. Please try again.']",
    message:
      'Error text lives in src/i18n/messages: return fail("generic") and show it through useErrorText or getErrorText (ADR 0022).',
  },
  {
    // A toast's text is a message too; the JSX rule below cannot see it.
    selector:
      "CallExpression[callee.object.name='toast'][arguments.0.type=/^(Literal|TemplateLiteral)$/], CallExpression[callee.name='toast'][arguments.0.type=/^(Literal|TemplateLiteral)$/]",
    message:
      'Toast text comes from the messages: toast.success(t("items.toasts.saved")) (ADR 0024).',
  },
  {
    // i18next/no-literal-string reads string literals only, so a template
    // with words in a text attribute (`Download ${name}`) slipped past it.
    // Only the template that is the value (or a branch of it), not a key
    // built for t(`${id}.title`).
    selector: [
      "JSXExpressionContainer > TemplateLiteral",
      "JSXExpressionContainer > ConditionalExpression > TemplateLiteral",
      "JSXExpressionContainer > LogicalExpression > TemplateLiteral",
    ]
      .map(
        (value) =>
          `JSXAttribute[name.name=/^(aria-label|ariaLabel|placeholder|title|alt|label|description|heading|hint|copyLabel|badge|lead)$/] > ${value} > TemplateElement[value.raw=/[A-Za-z]{2,}/]`,
      )
      .join(", "),
    message:
      'Text in an attribute comes from the messages, placeholders included: aria-label={t("items.actions.downloadNamed", { name })} (ADR 0024).',
  },
];

// No user-facing literal in JSX (feature 11, ADR 0024): text, the attributes a
// user reads or hears, and strings in JSX expressions (`{x ? "A" : "B"}`). The
// words come from src/i18n/messages through t(); a translator is called t or
// t<Something>. Left alone: punctuation, uppercase codes, file names, the brand
// and ⌘K. Constant tables outside JSX and metadata are left to the review.
const I18N_LITERALS = {
  mode: "jsx-only",
  "jsx-attributes": {
    include: [
      "aria-label",
      "ariaLabel",
      "placeholder",
      "title",
      "alt",
      "label",
      "description",
      "heading",
      "hint",
      "copyLabel",
      "badge",
      "lead",
    ],
    // Only the attributes above are checked: the rest are not text.
    exclude: [".*"],
  },
  callees: {
    exclude: [
      "i18n(ext)?",
      "t",
      "t[A-Z][A-Za-z]*",
      "t\\.(rich|markup)",
      "errorText",
      "typeLabel",
      "typeName",
      "format\\..*",
      "cn",
      "useTranslations",
      "getTranslations",
    ],
  },
  words: {
    exclude: [
      "[0-9!-/:-@[-`{-~·…–—\\s]+",
      "[A-Z_-]+",
      "DevStash",
      "⌘K",
      "[a-z0-9-]+\\.[a-z]+",
      "markdown",
    ],
  },
};
export const IMPURE_DOMAIN_MESSAGE =
  "Domain files are pure: no clock, randomness, env or I/O; pass the value in from the entry point or a service.";
const DOMAIN_PACKAGE_MESSAGE =
  "Domain files are pure: no package imports (framework, zod, SDK or node:*).";
export const DOMAIN_IMPURE_GLOBALS = [
  "process",
  "fetch",
  "XMLHttpRequest",
  "window",
  "document",
  "navigator",
  "localStorage",
  "sessionStorage",
  "globalThis",
  "crypto",
  "performance",
  "setTimeout",
  "setInterval",
  "self",
  "location",
  "queueMicrotask",
  "requestAnimationFrame",
  "setImmediate",
  "indexedDB",
  "WebSocket",
];

const restrictSyntax = (selectors = [], message = "") => [
  "error",
  ...SHARED_SYNTAX_BANS,
  ...selectors.map((selector) => ({ selector, message })),
];

// A text in a schema says whether Postgres stores or compares it: past the
// schema, U+0000 is a query that throws. lib/pagination.ts reads a text too, but
// hands on a number.
export const RAW_TEXT_IN_SCHEMA_MESSAGE =
  "Use storedText() for text that reaches Postgres, unstoredText() for any other (@/lib/stored-text).";

// Size limits ("Size limits" in context/coding-standards.md), counted without
// blank lines and comments. UI code (components with their hooks, pages) gets
// 80 lines per function, since JSX is long but flat; every other role gets 50.
const SIZE_IGNORES = [
  "src/**/*.test.ts",
  "src/**/*.test.tsx",
  // Demo data and states, like the tests (ADR 0026)
  "src/**/*.stories.tsx",
  "src/components/ui/**",
  "src/generated/**",
];
const maxFunctionLines = (max) => [
  "error",
  { max, skipBlankLines: true, skipComments: true, IIFEs: true },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // These rules rely on eslint-plugin-import, which declares ESLint up to
    // ^9: keep ESLint on 9 until it supports 10 (see "Known risks" in
    // docs/architecture.md).
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: [
            ...layerZones,
            ...internalZones,
            ...intraFeatureZones,
            hookZone,
            domainZone,
          ],
        },
      ],
      "import/no-cycle": ["error", { ignoreExternal: true }],
    },
  },
  {
    // no-deprecated reads the @deprecated tags of the installed packages, so it
    // needs type information.
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: { "@typescript-eslint/no-deprecated": "error" },
  },
  {
    // The same check as the "suggestCanonicalClasses" hint of the Tailwind
    // extension: `max-h-[400px]` must be written `max-h-100`. Only this rule of
    // the plugin: its other rules reorder and rewrap classes across the project.
    // components/ui is included, since the extension flags it too: a primitive
    // added with the shadcn CLI gets its canonical classes fixed by hand.
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "better-tailwindcss": betterTailwindcss },
    settings: {
      "better-tailwindcss": { entryPoint: "src/app/globals.css" },
    },
    // rootFontSize lets px values map to the spacing scale, as in the extension.
    rules: {
      "better-tailwindcss/enforce-canonical-classes": [
        "error",
        { rootFontSize: 16 },
      ],
    },
  },
  // no-restricted-imports: a later block replaces an earlier one for the files
  // it matches, so every block repeats the vendor SDK ban through restrictImports.
  {
    files: [
      "src/features/**/*.{ts,tsx}",
      "src/app/**/*.{ts,tsx}",
      "src/proxy.ts",
    ],
    rules: { "no-restricted-imports": restrictImports() },
  },
  {
    files: [
      "src/features/**/components/**/*.{ts,tsx}",
      "src/features/**/actions/**/*.{ts,tsx}",
      "src/components/common/**/*.{ts,tsx}",
      "src/app/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": restrictImports({
        paths: [{ name: "@/lib/postgres/prisma", message: NO_PRISMA_MESSAGE }],
        patterns: [
          {
            group: ["@/generated/prisma", "@/generated/prisma/*"],
            message: NO_PRISMA_MESSAGE,
          },
        ],
      }),
    },
  },
  {
    files: ["src/features/**/services/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": restrictImports({
        paths: ["next/headers", "next/cache", "next/navigation"].map(
          (name) => ({
            name,
            message:
              "Services take userId, ip and origin as parameters: read the request in the action, route or page.",
          }),
        ),
      }),
    },
  },
  {
    // The shared bans for all of src. Comes before the blocks below, which
    // set the rule again for their files with their own selectors added.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}", "src/lib/errors/validation.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(),
    },
  },
  {
    files: [
      "src/features/**/services/**/*.{ts,tsx}",
      "src/features/**/nextauth/**/*.{ts,tsx}",
    ],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        READ_IN_SERVICE_SELECTORS,
        NO_READ_IN_SERVICE_MESSAGE,
      ),
    },
  },
  {
    files: ["src/features/**/queries.ts", "src/features/**/queries/**/*.ts"],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        WRITE_IN_QUERIES_SELECTORS,
        NO_WRITE_IN_QUERIES_MESSAGE,
      ),
    },
  },
  {
    // The reads Prisma cannot express: the full-text ranking of search (ADR
    // 0018, a tsvector) and the first pages of /pinned (ADR 0031, N rows per
    // type). These files alone may call prisma.$queryRaw, the tagged template
    // that sends every value as a parameter. Writes, transactions,
    // $executeRaw, $queryRawUnsafe, $queryRawTyped and Prisma.raw stay
    // forbidden. The files are named: another needs a new ADR, not a wider
    // glob. This block comes after the one above and replaces its rule there.
    files: [
      "src/features/items/_internal/queries/search-ranking.ts",
      "src/features/collections/_internal/queries/search-ranking.ts",
      "src/features/items/_internal/queries/pinned-first-pages.ts",
    ],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        [
          WRITE_IN_QUERIES_SELECTORS[0],
          "MemberExpression[object.name='prisma'][property.name=/^\\$(transaction|executeRaw|queryRawUnsafe|queryRawTyped)/]",
          "MemberExpression[object.name='Prisma'][property.name='raw']",
        ],
        "A raw read file only reads, through the prisma.$queryRaw tagged template (ADR 0018, ADR 0031).",
      ),
    },
  },
  {
    files: ["src/features/**/schemas.ts"],
    rules: {
      "no-restricted-syntax": restrictSyntax(
        [
          "CallExpression[callee.property.name='string'][callee.object.name='z']",
          "CallExpression[callee.property.name='string'][callee.object.property.name='coerce']",
        ],
        RAW_TEXT_IN_SCHEMA_MESSAGE,
      ),
    },
  },
  {
    // Allowlist: a domain file imports no package at all (react, zod, node:*,
    // SDKs...). Relative and "@/" imports are checked by domainZone above.
    // Colocated tests are not domain code and import vitest; they keep the
    // vendor SDK ban from the features block.
    files: DOMAIN_FILES,
    ignores: DOMAIN_TESTS,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.{1,2}/|@/).",
              message: DOMAIN_PACKAGE_MESSAGE,
            },
          ],
        },
      ],
    },
  },
  {
    // A domain file reads no clock, randomness, environment or outside world:
    // `now` and every such value come in as parameters. The globals are
    // matched by scope, so an alias or a destructuring is caught too; Date and
    // Math stay allowed, all but their impure members, which are matched as
    // written (`Date.now`): a deliberate detour (`const { now } = Date`) is
    // left to the review. A dynamic import() of a package, which
    // no-restricted-imports does not read, is refused here too.
    files: DOMAIN_FILES,
    ignores: DOMAIN_TESTS,
    rules: {
      "no-restricted-globals": [
        "error",
        ...DOMAIN_IMPURE_GLOBALS.map((name) => ({
          name,
          message: IMPURE_DOMAIN_MESSAGE,
        })),
      ],
      "no-restricted-syntax": restrictSyntax(
        [
          "MemberExpression[object.name='Date'][property.name='now']",
          "CallExpression[callee.name='Date']",
          "NewExpression[callee.name='Date'][arguments.length=0]",
          "MemberExpression[object.name='Math'][property.name='random']",
        ],
        IMPURE_DOMAIN_MESSAGE,
      ).concat({
        selector: "ImportExpression[source.value=/^(?!\\.{1,2}\\/|@\\/)./]",
        message: DOMAIN_PACKAGE_MESSAGE,
      }),
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: SIZE_IGNORES,
    rules: {
      "max-lines-per-function": maxFunctionLines(50),
      "max-lines": [
        "error",
        { max: 250, skipBlankLines: true, skipComments: true },
      ],
      complexity: ["error", 15],
    },
  },
  {
    // Browser helpers in components/ (put-file, fetch-item-detail) are plain
    // functions and keep the 50 lines of the logic roles.
    files: [
      "src/features/**/components/**/*.tsx",
      "src/features/**/components/hooks/use-*.ts",
      "src/components/common/**/*.{ts,tsx}",
      "src/app/**/*.tsx",
    ],
    ignores: SIZE_IGNORES,
    rules: { "max-lines-per-function": maxFunctionLines(80) },
  },
  {
    // One place writes a log line, src/lib/observability/logger.ts: it keeps an email, a title
    // or a raw error out of the logs and sends the caught errors to Sentry.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/observability/logger.ts", "src/**/*.test.{ts,tsx}"],
    rules: { "no-console": "error" },
  },
  {
    // `logger.error` returns a promise that is the flush of the event: a call
    // that is not awaited can lose it when the function answers and freezes.
    // Needs type information.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}", "src/generated/**"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  {
    // Playwright's `expect(...)` and page calls return promises: one that is
    // not awaited passes the test without checking anything; so do the
    // `play` steps of a story (the src/ block above covers the stories, this
    // one the Storybook config). Needs type information. The architecture
    // rules above cover src/ only.
    files: ["e2e/**/*.ts", "playwright.config.ts", ".storybook/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  {
    // A spec takes `test` and `expect` from e2e/support/test.ts, whose fixture
    // fails a test on any Content-Security-Policy violation (ADR 0036): one
    // taken from @playwright/test would skip that guard. Types stay allowed.
    files: ["e2e/**/*.spec.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test", "expect"],
              allowTypeImports: true,
              message:
                "Import test and expect from ./support/test, which checks the Content-Security-Policy.",
            },
          ],
        },
      ],
    },
  },
  {
    // No literal UI text in JSX (I18N_LITERALS). The shadcn
    // primitives are included: they ship an English "Close" for the screen
    // reader. Left out: the tests and the stories, whose text is demo
    // content (ADR 0026), and what is bilingual by design (ADR 0024): the
    // legal pages with their link between the two languages, and the root
    // error pages, which no provider reaches.
    files: ["src/**/*.tsx"],
    ignores: [
      "src/**/*.test.tsx",
      "src/**/*.stories.tsx",
      "src/app/(marketing)/_legal/**",
      "src/app/(marketing)/_components/legal/LegalPage.tsx",
      "src/components/common/bilingual/BilingualErrorText.tsx",
      "src/app/global-error.tsx",
      // The throw routes of the end-to-end build only (scripts/e2e-build.ts):
      // no user ever sees them.
      "src/app/(e2e)/**",
    ],
    plugins: { i18next },
    rules: { "i18next/no-literal-string": ["error", I18N_LITERALS] },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Copied from node_modules by scripts/copy-monaco.mjs:
    "public/monaco/**",
    // Written by Playwright (the HTML report ships .js viewer files):
    "playwright-report/**",
    "test-results/**",
    // Written by `npm run build-storybook`:
    "storybook-static/**",
  ]),
]);

export default eslintConfig;
