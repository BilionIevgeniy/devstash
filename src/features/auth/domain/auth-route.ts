// The providers of auth.config.ts. A new one gets its id here too: without it
// its first sign-in is a 404.
const PROVIDER_IDS: ReadonlySet<string> = new Set(["github", "credentials"]);

const BASE = "/api/auth/";

// Whether a path under /api/auth is one Auth.js can serve. For a provider it
// does not have, and for a callback that names none, Auth.js throws a plain
// error, which reads like a fault of ours: a scanner that tries
// /api/auth/callback/google would be an event and a mail (ADR 0044). Every
// other path stays its own to refuse.
export function isServedAuthPath(pathname: string): boolean {
  if (!pathname.startsWith(BASE)) return false;
  const [action, providerId] = pathname
    .slice(BASE.length)
    .split("/")
    .filter(Boolean);
  if (providerId === undefined) return action !== "callback";
  return PROVIDER_IDS.has(providerId);
}
