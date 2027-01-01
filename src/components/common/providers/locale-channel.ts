import "client-only";

// That the language changed in this browser, told from tab to tab. Never which
// one: the choice is the httpOnly cookie, which no script can read (ADR 0024),
// and two tabs can choose at once. The order in which their scripts run is not
// the order in which the cookie was written, so a tab that hears of a change
// asks the server again (LocaleSync). Each tab tells after its own cookie is
// stored, so the last one written is always followed by a message. A message
// and not localStorage (createStorageStore), which would be a second copy of
// the cookie and one more stored value to declare.

const CHANNEL_NAME = "devstash-locale";

type Message =
  | { type: "changed"; at: number }
  /** A new document asks: a change made while it loaded was not heard. */
  | { type: "which" }
  | { type: "known"; at: number };

let channel: BroadcastChannel | undefined;
/** How many changes this document knows of: what LocaleSync has to follow. */
let changes = 0;
/** When the last one was. The clock only tells an answer that is news. */
let changedAt: number | undefined;
/**
 * When this document began to load, on the clock the other tabs use.
 * `performance.timeOrigin` may be on another: it is fixed with the process and
 * does not follow a sleep or a clock that is set.
 */
let loadedFrom = 0;
const listeners = new Set<() => void>();

function isMessage(data: unknown): data is Message {
  if (typeof data !== "object" || data === null || !("type" in data)) {
    return false;
  }
  if (data.type === "which") return true;
  return (
    (data.type === "changed" || data.type === "known") &&
    "at" in data &&
    typeof data.at === "number"
  );
}

function tellThisDocument(): void {
  for (const listener of listeners) listener();
}

function noteChange(at: number): void {
  changes += 1;
  changedAt = Math.max(at, changedAt ?? 0);
}

function receive({ data }: MessageEvent<unknown>): void {
  if (!isMessage(data)) return;
  if (data.type === "which") {
    if (changedAt !== undefined) send({ type: "known", at: changedAt });
    return;
  }
  // An answer goes to every tab. It is news to one that has not heard of that
  // change, and to a new document only when the change came after the start of
  // its load: its HTML is newer than any change before.
  const isNews = data.at > (changedAt ?? loadedFrom);
  if (data.type === "known" && !isNews) return;
  noteChange(data.at);
  tellThisDocument();
}

// A page of the back-forward cache may have missed a message, also when the
// layout that has to follow is hidden. No change is known, so nobody is told.
function onPageShow({ persisted }: PageTransitionEvent): void {
  if (!persisted) return;
  changes += 1;
  tellThisDocument();
}

// One channel for the document, opened with the first use and never closed: a
// layout that is hidden (React's <Activity>) has no effects, and must still
// find out on its return that there was a change.
function open(): BroadcastChannel | undefined {
  if (channel || typeof BroadcastChannel === "undefined") return channel;
  channel = new BroadcastChannel(CHANNEL_NAME);
  loadedFrom = Date.now() - performance.now();
  channel.addEventListener("message", receive);
  window.addEventListener("pageshow", onPageShow);
  send({ type: "which" });
  return channel;
}

function send(message: Message): void {
  channel?.postMessage(message);
}

/** The changes since this document began, in any tab. */
export function languageChanges(): number {
  return changes;
}

// After the cookie is stored, or a tab that asks the server at once would get
// the old language again. The channel never answers its sender. `hereToo` tells
// the layouts of this document as well: for the homepage's link, whose request
// may end after the visitor has gone on to a sign-in page. The user menu leaves
// it out, since its action has refreshed this tab already.
export function announceLanguageChange({
  hereToo = false,
}: { hereToo?: boolean } = {}): void {
  open();
  const at = Date.now();
  noteChange(at);
  send({ type: "changed", at });
  if (hereToo) tellThisDocument();
}

export function onLanguageChange(listener: () => void): () => void {
  open();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
