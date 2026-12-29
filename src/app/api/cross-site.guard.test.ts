import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// A route has no origin check of its own, so each writing method starts with
// the gate of lib/http/same-origin-json.ts (ADR 0041). A scan of the text: it
// counts the gates against the writing methods of a file, and does not see
// which method a gate is in or whether it stands first. That is what the
// route's own test shows: nothing is spent for a refused request.
const WRITING_FUNCTION =
  /export\s+(?:async\s+)?function\s+(?:POST|PUT|PATCH|DELETE)\b/g;
// Any other way to export one. No gate can be counted in such a file, so it
// needs a named exception, or the plain form above.
const OTHER_EXPORT =
  /export\s+(?:const|let)\s[^;]*\b(?:POST|PUT|PATCH|DELETE)\b|export\s+\{[^}]*\b(?:POST|PUT|PATCH|DELETE)\b|export\s+\*/;
const GATE =
  /const refused = refuseCrossSiteJson\(request\);\s+if \(refused\) return refused;/g;
const GATED_HELPER = /return streamAiAnswer\(/g;
const STREAM_HELPER = "src/app/api/ai/_shared/stream-answer.ts";

// A route that must answer callers outside our pages, with its own proof.
const OWN_PROOF: Record<string, string> = {
  "src/app/api/webhooks/stripe/route.ts": "Stripe calls it: the signature",
  "src/app/api/auth/[...nextauth]/route.ts":
    "Auth.js checks its CSRF token and the cookies of its own flows",
};

const count = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].length;

function hasWritingMethod(text: string): boolean {
  return count(text, WRITING_FUNCTION) > 0 || OTHER_EXPORT.test(text);
}

function isGated(text: string): boolean {
  if (OTHER_EXPORT.test(text)) return false;
  const gates = count(text, GATE) + count(text, GATED_HELPER);
  return gates >= count(text, WRITING_FUNCTION);
}

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(path);
    // `route.e2e.ts` is a route of the end-to-end build (scripts/e2e-build.ts).
    return /^route\.(e2e\.)?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

const GATED_POST = `export async function POST(request: Request) {
  const refused = refuseCrossSiteJson(request);
  if (refused) return refused;
}`;

describe("the cross-site gate of the routes", () => {
  const writing = routeFiles("src/app").filter((path) =>
    hasWritingMethod(readFileSync(path, "utf8")),
  );

  it("passes a gated method and a route that only reads", () => {
    expect(isGated(GATED_POST)).toBe(true);
    expect(hasWritingMethod("export async function GET() {}")).toBe(false);
  });

  it.each([
    "export async function POST(request: Request) {}",
    `${GATED_POST}\nexport async function DELETE(request: Request) {}`,
    "export function POST(request: Request) {\n  refuseCrossSiteJson(request);\n}",
    "export const GET = a, DELETE = b;",
    "export const { GET, POST } = handlers;",
    'export { PATCH } from "./other";',
    'export * from "./other";',
  ])("sees a writing method without its gate in %j", (text) => {
    expect(hasWritingMethod(text)).toBe(true);
    expect(isGated(text)).toBe(false);
  });

  it("finds the routes it guards", () => {
    expect(writing.length).toBeGreaterThan(5);
  });

  it.each(writing)("%s refuses a foreign page or has its own proof", (path) => {
    if (path in OWN_PROOF) return;
    expect(isGated(readFileSync(path, "utf8"))).toBe(true);
  });

  it("the helper of the AI routes has the gate", () => {
    expect(count(readFileSync(STREAM_HELPER, "utf8"), GATE)).toBe(1);
  });

  it("names only routes that exist", () => {
    for (const path of Object.keys(OWN_PROOF)) expect(writing).toContain(path);
  });
});
