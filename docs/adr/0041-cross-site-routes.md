# 0041. A route only our pages call refuses a foreign page

- Status: accepted
- Date: 2026-12-29
- Extends: [ADR 0024](0024-locale-decision.md) (`/api/locale`) and [ADR 0034](0034-consent-and-field-measurement.md) (`/api/vitals`), which had the gate for one route each

## Context

Next.js compares `Origin` with the host for a Server Action and does nothing of the kind for a Route Handler. Two of our routes had a gate of their own, `refuseCrossSiteJson`; the others rested on the session cookie being `SameSite=Lax`. Measured on the production build of `385b77a` with a real browser:

- Registration needs no session, so there is no cookie to hold back: a `text/plain` request of any site (no preflight) created an account and sent an email from our domain. The limit per address does not see it, since every visitor of the foreign page has an address of their own
- A link carries a Lax cookie: from a foreign page it started the export and used up the user's one export a minute
- Lax compares sites, not origins: a form of another origin of the same site reached the AI quota signed in. `*.vercel.app` is on the Public Suffix List, so this waits for a domain of our own with a second host on it

The foreign page could read none of the answers.

## Decision

**The gate stands first in the handler, before the session, the body and the limits** (`lib/http/same-origin-json.ts`):

- **A route with a writing method** calls `refuseCrossSiteJson`: 415 for anything but JSON, 403 when `Sec-Fetch-Site` names another origin. A guard test (`src/app/api/cross-site.guard.test.ts`) fails for one without it
- **A GET that spends a limit or has another effect** calls `refuseCrossSite`, the second half: `/api/export`, `/api/search`. No test finds such a route, so it is on the author and the reviewer
- **Exceptions have a proof of their own** and are named in the guard: the Stripe webhook (signature) and Auth.js's routes (CSRF token). The daily cron is a GET with a bearer secret. A future `api/v1` authenticates by key and joins the list

In the route and not in the proxy: its matcher covers pages, and the webhook and the cron must stay reachable. Not a comparison of `Origin` with `APP_URL`: a preview has an origin of its own, and a GET of the same origin sends no `Origin`.

## Consequences

- It stops foreign pages in a browser. A client that is no browser sets any header; the rate limits answer it
- A browser that sends no `Sec-Fetch-Site` (Safari before 16.4) passes `refuseCrossSite`, so a foreign link to the export or the search still works there. Refusing it would take these users' own export away. The JSON routes keep their first half
- `/api/export` typed into the address bar is refused (`none`); the settings page is the way to it
- A foreign call of an AI route is answered 415 or 403 where a signed-out one was 401
