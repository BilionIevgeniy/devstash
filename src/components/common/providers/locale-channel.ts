import "client-only";

import { isLocale, type Locale } from "@/i18n/config";

// The language chosen in this browser, told from tab to tab. The choice itself
// is the httpOnly cookie, which no script can read (ADR 0024), so a tab learns
// of it by a message and asks the server again (LocaleSync). A message and not
// localStorage (createStorageStore): a second copy of the cookie could
// disagree with it, and would be one more stored value to declare.

const CHANNEL_NAME = "devstash-locale";
/** A new document asks, since a choice made while it loaded was not heard. */
const ASK = "which";

/** `at` orders the choices of all tabs: an old answer never beats a new one. */
interface Choice {
  locale: Locale;
  at: number;
}

let channel: BroadcastChannel | undefined;
let chosen: Choice | undefined;
const listeners = new Set<() => void>();

function isChoice(data: unknown): data is Choice {
  return (
    typeof data === "object" &&
    data !== null &&
    "locale" in data &&
    isLocale(data.locale) &&
    "at" in data &&
    typeof data.at === "number"
  );
}

// One channel for the document, opened with the first use and never closed: a
// layout that is hidden (React's <Activity>) has no effects, and must still
// find out on its return what was chosen meanwhile.
function open(): BroadcastChannel | undefined {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
    if (data === ASK && chosen !== undefined) channel?.postMessage(chosen);
    if (!isChoice(data) || data.at <= (chosen?.at ?? 0)) return;
    chosen = data;
    tellThisDocument();
  });
  channel.postMessage(ASK);
  return channel;
}

/** The last language chosen since this document began, in any tab. */
export function chosenLocale(): Locale | undefined {
  return chosen?.locale;
}

function tellThisDocument(): void {
  for (const listener of listeners) listener();
}

// After the cookie is set: a tab that asked the server earlier would get the
// old language again. The channel never answers its sender. `hereToo` tells the
// layouts of this document as well: for the homepage's link, whose request may
// end after the visitor has gone on to a sign-in page. The user menu leaves it
// out, since its action has refreshed this tab already.
export function announceLocale(
  locale: Locale,
  { hereToo = false }: { hereToo?: boolean } = {},
): void {
  chosen = { locale, at: Date.now() };
  open()?.postMessage(chosen);
  if (hereToo) tellThisDocument();
}

export function onLocaleAnnounced(listener: () => void): () => void {
  open();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
