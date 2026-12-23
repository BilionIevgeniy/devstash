import { DASHBOARD_PATH, SIGN_IN_PATH } from "./auth-paths";

// One leading slash, so `//host` is out, and printable ASCII with no backslash,
// which browsers read as a slash. The proxy percent-encodes real paths, and
// anything above U+00FF would make the redirect header itself throw.
const INTERNAL_PATH = /^\/(?!\/)[\x21-\x5b\x5d-\x7e]*$/;

// A page, never a route handler: a redirect into `/api/*` (Auth.js's own
// routes answer with redirects of their own) would start a chain of redirects
// from a Server Action (GHSA-4f2j-f7g9-g3gf). Dot segments, also encoded, are
// refused too, since the browser resolves `/x/../api` to `/api`.
const API_PATH = /^\/api(?:[/?#]|$)/i;
const DOT_SEGMENT = /\/(?:\.|%2e){1,2}(?:[/?#]|$)/i;

// The value comes from the URL or a form field, so it is never trusted: only a
// page on this site is followed.
export function safeCallbackPath(value: unknown): string {
  return typeof value === "string" &&
    INTERNAL_PATH.test(value) &&
    !API_PATH.test(value) &&
    !DOT_SEGMENT.test(value)
    ? value
    : DASHBOARD_PATH;
}

// The sign-in page that leads on to the path afterwards; the default path
// needs no parameter.
export function signInHref(callbackPath: string): string {
  if (callbackPath === DASHBOARD_PATH) return SIGN_IN_PATH;
  return `${SIGN_IN_PATH}?callbackUrl=${encodeURIComponent(callbackPath)}`;
}
