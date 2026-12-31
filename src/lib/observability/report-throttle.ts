import { errorFrames, errorSummary } from "@/lib/errors/error-summary";

// A dependency that is down fails every request, and each failure would be an
// event of a small monthly quota: twenty loads of the dashboard without a
// database made 46. The same failure is sent once a minute per server instance,
// caught or not; every occurrence is still in the log.
const REPORT_INTERVAL_MS = 60_000;
const MAX_TRACKED_FAILURES = 200;

// On globalThis: the bundler gives the instrumentation, the pages and the routes
// a copy of this module each, and one instance keeps one count.
const STORE = Symbol.for("devstash.lastReported");
const globalStore = globalThis as { [STORE]?: Map<string, number> };

function lastReported(): Map<string, number> {
  return (globalStore[STORE] ??= new Map());
}

// The first frames of an error of Prisma are the library's own, five of them and
// the same for every query. Which of our reads failed stands after them.
const FOREIGN_FRAME = /[\\/]node_modules[\\/]|\(?node:/;
const KEY_FRAMES = 3;

function ownFrames(error: unknown): string[] {
  const frames = errorFrames(error);
  const own = frames.filter((frame) => !FOREIGN_FRAME.test(frame));
  return (own.length > 0 ? own : frames).slice(0, KEY_FRAMES);
}

// The same failure: our sentence, the class and codes of the error, and where in
// our code it was thrown in, so two bugs of one page rarely hide each other.
function failureKey(message: string, error: unknown): string {
  const { name, code, status } = errorSummary(error);
  return [message, name, code, status, ...ownFrames(error)].join("|");
}

export function shouldReport(message: string, error: unknown): boolean {
  const reported = lastReported();
  const key = failureKey(message, error);
  const now = Date.now();
  const last = reported.get(key);
  if (last !== undefined && now - last < REPORT_INTERVAL_MS) return false;
  if (reported.size >= MAX_TRACKED_FAILURES) reported.clear();
  reported.set(key, now);
  return true;
}
