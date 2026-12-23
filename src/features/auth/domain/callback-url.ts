import { DASHBOARD_PATH, SIGN_IN_PATH } from "./auth-paths";

// One leading slash, so `//host` is out, and printable ASCII with no backslash,
// which browsers read as a slash. The proxy percent-encodes real paths, and
// anything above U+00FF would make the redirect header itself throw.
const INTERNAL_PATH = /^\/(?!\/)[\x21-\x5b\x5d-\x7e]*$/;

// A page, never a route handler: a redirect into `/api/*` (Auth.js's own
// routes answer with redirects of their own) would start a chain of redirects
// from a Server Action (GHSA-4f2j-f7g9-g3gf). Dot segments are refused too,
// since the browser resolves `/x/../api` to `/api`.
const API_PATH = /^\/api(?:\/|$)/i;
const DOT_SEGMENT = /\/\.{1,2}(?:\/|$)/;
// What INTERNAL_PATH refuses in the raw value, once more after the decode:
// `/%2F%2Fhost` decodes to `///host`, and `%5C` to a backslash.
const DECODED_UNSAFE = /^\/\/|\\/;

// The path once decoded, as Vercel's routing decodes it before it picks a
// function (`/%61pi/export` reaches `/api/export` there) and as the browser
// reads `%2e` as a dot; the query and the hash are no part of the route. Null
// for a path that does not decode.
function decodedPathname(value: string): string | null {
  const [pathname] = value.split(/[?#]/, 1);
  try {
    return decodeURIComponent(pathname);
  } catch {
    return null;
  }
}

// The value comes from the URL or a form field, so it is never trusted: only a
// page on this site is followed.
export function safeCallbackPath(value: unknown): string {
  if (typeof value !== "string" || !INTERNAL_PATH.test(value)) {
    return DASHBOARD_PATH;
  }
  const pathname = decodedPathname(value);
  return pathname !== null &&
    !DECODED_UNSAFE.test(pathname) &&
    !API_PATH.test(pathname) &&
    !DOT_SEGMENT.test(pathname)
    ? value
    : DASHBOARD_PATH;
}

// Where Auth.js goes after a flow of its own (its `callbackUrl` parameter or
// cookie, the answer of the `signIn` callback): the same filter as every other
// callback, so `/api/auth/signin/github?callbackUrl=/api/export` cannot lead
// into a route handler; another site leads to the dashboard.
export function safeAuthRedirect(url: string, baseUrl: string): string {
  const path = url.startsWith("/") ? url : sameOriginPath(url, baseUrl);
  return `${baseUrl}${safeCallbackPath(path)}`;
}

function sameOriginPath(url: string, baseUrl: string): string | null {
  if (!URL.canParse(url)) return null;
  const target = new URL(url);
  return target.origin === baseUrl
    ? `${target.pathname}${target.search}${target.hash}`
    : null;
}

// The sign-in page that leads on to the path afterwards; the default path
// needs no parameter.
export function signInHref(callbackPath: string): string {
  if (callbackPath === DASHBOARD_PATH) return SIGN_IN_PATH;
  return `${SIGN_IN_PATH}?callbackUrl=${encodeURIComponent(callbackPath)}`;
}
