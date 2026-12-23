import { describe, expect, it } from "vitest";

import { safeAuthRedirect, safeCallbackPath, signInHref } from "./callback-url";
import { switchAccountHref } from "./account-switch";

const DEFAULT = "/dashboard";

describe("safeCallbackPath", () => {
  it.each([
    "/dashboard",
    "/",
    "/items/snippets",
    "/items/snippets/abc123?tab=edit&page=2#notes",
    "/collections/%E6%97%A5%E6%9C%AC",
  ])("keeps the internal path %s", (path) => {
    expect(safeCallbackPath(path)).toBe(path);
  });

  it.each([
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "https://evil.com",
    "/%2F%2Fevil.com",
    "/%5C%5Cevil.com",
    "javascript:alert(1)",
    "dashboard",
    "",
  ])("rejects %s, which does not stay on this site", (value) => {
    expect(safeCallbackPath(value)).toBe(DEFAULT);
  });

  it.each([
    "/api",
    "/api/auth/signin/github",
    "/API/auth/signout",
    "/api?x=1",
    "/x/../api/auth/signin",
    "/x/%2E%2E/api/auth",
    "/x/.%2e/api",
    "/./api/export",
    "/items/..",
    "/api#x",
    "/%61pi/export",
    "/%41PI/export",
    "/api%2Fexport",
    "/%2Fapi/export",
    "/%5Capi",
  ])("rejects %s, which leads to a route handler and not a page", (value) => {
    expect(safeCallbackPath(value)).toBe(DEFAULT);
  });

  it.each([
    "/apis",
    "/items/api",
    "/items/a..b",
    "/items/.hidden",
    "/items/snippets?q=/../api",
    "/items/snippets#/../api",
    // Decoded once it is `/%61pi`, which no router decodes again
    "/%2561pi",
  ])("keeps %s, which only looks like a route handler", (path) => {
    expect(safeCallbackPath(path)).toBe(path);
  });

  it.each(["/a\tb", "/a b", "/a\nb", "/\t/evil.com"])(
    "rejects whitespace and control characters in %j",
    (value) => {
      expect(safeCallbackPath(value)).toBe(DEFAULT);
    },
  );

  it("rejects a path that does not decode", () => {
    expect(safeCallbackPath("/a%zz")).toBe(DEFAULT);
  });

  it("rejects non-ASCII, which would make the redirect header throw", () => {
    expect(safeCallbackPath("/日本語")).toBe(DEFAULT);
  });

  it.each([[null], [undefined], [42], [["/items", "/pinned"]]])(
    "falls back for the non-string value %j",
    (value) => {
      expect(safeCallbackPath(value)).toBe(DEFAULT);
    },
  );
});

describe("safeAuthRedirect", () => {
  const BASE = "https://devstash.test";

  it.each([
    ["/collections", "/collections"],
    [`${BASE}/items/snippets?page=2#x`, "/items/snippets?page=2#x"],
    [
      "/sign-in?error=GitHubEmailUnverified",
      "/sign-in?error=GitHubEmailUnverified",
    ],
    [switchAccountHref("github"), switchAccountHref("github")],
    [
      "/sign-in?error=OAuthAccountNotLinked",
      "/sign-in?error=OAuthAccountNotLinked",
    ],
  ])("follows the page %s on this site", (url, path) => {
    expect(safeAuthRedirect(url, BASE)).toBe(`${BASE}${path}`);
  });

  it.each([
    "/api/export",
    `${BASE}/api/export`,
    `${BASE}/%61pi/export`,
    "https://evil.example/items",
    "//evil.example",
    "not a url",
  ])("leads %s to the dashboard", (url) => {
    expect(safeAuthRedirect(url, BASE)).toBe(`${BASE}${DEFAULT}`);
  });
});

describe("signInHref", () => {
  it("leaves the default path out", () => {
    expect(signInHref("/dashboard")).toBe("/sign-in");
  });

  it("carries another path, query included, as one encoded parameter", () => {
    const href = signInHref("/settings/delete-account?token=t&email=a%40b.co");
    expect(
      new URL(href, "https://x.test").searchParams.get("callbackUrl"),
    ).toBe("/settings/delete-account?token=t&email=a%40b.co");
  });
});
