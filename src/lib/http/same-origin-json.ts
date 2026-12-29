import { fail } from "@/lib/errors/action-result";
import { jsonError } from "@/lib/http/api-response";

// The gates of the routes that only the pages of this app call (ADR 0041). A
// route has no built-in origin check, and SameSite=Lax is no replacement: it
// lets the cookie through on a link and from every origin of the same site,
// and a route without a session has no cookie to hold back. Both return the
// refusal to answer, or null when the request may go on, and stand first in
// the handler: before the session, the body and the limits. They stop foreign
// pages in a browser, not a client that sets its own headers.

// Refuses a browser that says the request does not come from this origin, also
// one with the address typed by hand ("none"). For a GET that spends a limit.
// Not compared with APP_URL: a preview deployment has an origin of its own. A
// request without the header passes: browsers before Safari 16.4 do not send
// it, and refusing them would take the user's own export away.
export function refuseCrossSite(request: Request): Response | null {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin") {
    return jsonError(fail("invalidRequest"), 403);
  }
  return null;
}

// For a POST: JSON only besides. A form cannot send that type, and a
// cross-origin fetch with it needs a CORS preflight, which these routes answer
// without the headers that would allow it, so the POST is never sent.
export function refuseCrossSiteJson(request: Request): Response | null {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("application/json")) {
    return jsonError(fail("invalidRequest"), 415);
  }
  return refuseCrossSite(request);
}
