// Auth.js signs the session token anew on every read, and its proxy wrapper puts
// the new cookie on the answer, whatever asked. An answer to a prefetch or a soft
// navigation that is still under way at a sign-out would then bring the session
// back after it: the homepage opens, and the account behind it too. So only a
// document load renews the session. By the time a page can be clicked, the
// headers of its own document are in.

// `Sec-Fetch-Dest` and not the RSC headers: Next takes those off the request
// before the proxy sees it. A request without the header counts as a document
// load: a browser too old to send it keeps the session it would otherwise lose.
export function isDocumentLoad(secFetchDest: string | null): boolean {
  return secFetchDest === null || secFetchDest === "document";
}

// Both names of Auth.js (over https with the prefix) and the numbered parts a
// long token is cut into.
const SESSION_COOKIE = /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?=/;

// The `Set-Cookie` lines without the session's. A removal goes too: next to a new
// value it only clears old parts, and one that came late would end a session
// begun meanwhile. An unreadable or expired cookie opens nothing, and the next
// document load removes it. A revoked one the proxy does not know: it stays, of
// no use, until GET /api/auth/session or a sign-in ends it.
export function withoutSessionCookie(setCookies: readonly string[]): string[] {
  return setCookies.filter((line) => !SESSION_COOKIE.test(line));
}
