import "client-only";

// The browser side of GET /api/auth/session. The body `null` is the one answer
// that means "no session" and a body with a user the one that means a session.
// Anything else (a server error, a page of Auth.js or of a network in between)
// says nothing about it and throws, so each caller decides what not knowing
// means.
export async function fetchHasSession(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/auth/session", { signal });
  if (!response.ok) throw new Error("The session could not be read");
  const body = (await response.json()) as { user?: unknown } | null;
  if (body === null) return false;
  if (body.user) return true;
  throw new Error("The session could not be read");
}
