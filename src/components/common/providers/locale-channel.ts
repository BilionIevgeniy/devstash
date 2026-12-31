import "client-only";

import { isLocale, type Locale } from "@/i18n/config";

// The language chosen in this browser, told from tab to tab. The choice itself
// is the httpOnly cookie, which no script can read (ADR 0024), so a tab learns
// of it by a message and asks the server again (LocaleSync). A message and not
// localStorage (createStorageStore): a second copy of the cookie could
// disagree with it, and would be one more stored value to declare.

const CHANNEL_NAME = "devstash-locale";

let channel: BroadcastChannel | undefined;
let chosen: Locale | undefined;
const listeners = new Set<() => void>();

// One channel for the document, opened with the first use and never closed: a
// layout that is hidden (React's <Activity>) has no effects, and must still
// find out on its return what was chosen meanwhile.
function open(): BroadcastChannel | undefined {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
    if (!isLocale(data)) return;
    chosen = data;
    for (const listener of listeners) listener();
  });
  return channel;
}

/** The last language chosen since this document began, in any tab. */
export function chosenLocale(): Locale | undefined {
  return chosen;
}

// After the cookie is set: a tab that asked the server earlier would get the
// old language again. This document's own listeners are not told, since the
// choice already refreshes or leaves the page it was made on.
export function announceLocale(locale: Locale): void {
  open()?.postMessage(locale);
  chosen = locale;
}

export function onLocaleAnnounced(listener: () => void): () => void {
  open();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
