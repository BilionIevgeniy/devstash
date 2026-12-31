import {
  httpIntegration,
  init,
  type ErrorEvent,
  type EventHint,
} from "@sentry/nextjs";
import { shouldReport } from "@/lib/observability/report-throttle";
import {
  type Integration,
  sentryBaseOptions,
} from "@/lib/observability/sentry";
import { SAFE_MESSAGE_TAG, scrubEvent } from "@/lib/observability/sentry-scrub";

// The server half of the Sentry client, apart from lib/observability/sentry.ts because the
// browser build of the SDK has no `httpIntegration` and the two halves share
// that file. Only src/instrumentation.ts imports it, on the Node.js runtime.

const REMOVED_INTEGRATIONS: ReadonlySet<string> = new Set([
  // With these two the SDK counts every request as a "session" and sends the
  // counts to Sentry once a minute, errors or not. Release health is not used,
  // and nothing should leave the server without an error.
  "Http",
  "ProcessSession",
  // It drops an event that equals the one before, however long ago that was, so
  // an outage of hours would read as one event. How often the same failure goes
  // out is decided in one place, report-throttle.ts.
  "Dedupe",
]);

// What our own capture functions report is throttled before it gets here. A
// promise that rejects with nobody listening goes to the SDK directly, so it is
// counted here.
function throttledScrub(event: ErrorEvent, hint: EventHint): ErrorEvent | null {
  const isOurs = event.tags?.[SAFE_MESSAGE_TAG] === "1";
  if (!isOurs && !shouldReport("Outside our code", hint.originalException)) {
    return null;
  }
  return scrubEvent(event);
}

export function initSentryServer(): void {
  // The DSN of the browser ships in the page, so anyone can post events with
  // it, and a flood of them would use up the quota and the rate limit of that
  // key before a real error of the server arrives. The server has a key of its
  // own when SENTRY_DSN is set (a second client key of the same project, never
  // built into the bundle); without it, it falls back to the public one.
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
  init({
    ...sentryBaseOptions(dsn),
    beforeSend: throttledScrub,
    integrations: (integrations: Integration[]) => [
      ...integrations.filter(({ name }) => !REMOVED_INTEGRATIONS.has(name)),
      // The replacement for the Http integration of the Next.js SDK, which
      // leaves the spans of incoming requests to Next.js itself.
      httpIntegration({ disableIncomingRequestSpans: true, sessions: false }),
    ],
  });
}
