import NextAuth, { type NextAuthRequest } from "next-auth";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";
import {
  isDocumentLoad,
  withoutSessionCookie,
} from "@/features/auth/domain/session-renewal";
import authConfig from "@/features/auth/nextauth/auth.config";

const { auth } = NextAuth(authConfig);

// A Server Action call is let through: answered here with a 307, it reaches the
// browser as "An unexpected response was received from the server" instead of
// a redirect, so the page shows an error and never goes to sign-in. Each action
// checks the session itself (getSessionUser or auth()) and redirects, and the
// page rendered after it reads the session too. Only a POST carries an action;
// any other request with the header is still sent to sign-in.
function isServerActionCall(req: Request): boolean {
  return req.method === "POST" && req.headers.has("next-action");
}

// The two parameters choose the type of a proxy among those of `auth()`, whose
// other one is a route handler.
type Guard = (
  req: NextAuthRequest,
  event: NextFetchEvent,
) => NextResponse | undefined;

const sendGuestsToSignIn: Guard = (req) => {
  if (!req.auth && !isServerActionCall(req)) {
    const signInUrl = new URL(authConfig.pages.signIn, req.nextUrl.origin);
    signInUrl.searchParams.set(
      "callbackUrl",
      req.nextUrl.pathname + req.nextUrl.search,
    );
    return NextResponse.redirect(signInUrl);
  }
};
const guard = auth(sendGuestsToSignIn);

// Only a document load renews the session (domain/session-renewal.ts, ADR 0037).
export async function proxy(req: NextRequest, event: NextFetchEvent) {
  const response = await guard(req, event);
  if (!response || isDocumentLoad(req.headers.get("sec-fetch-dest"))) {
    return response;
  }
  const kept = withoutSessionCookie(response.headers.getSetCookie());
  response.headers.delete("set-cookie");
  for (const line of kept) response.headers.append("set-cookie", line);
  return response;
}

// Every prefix here must also be in NOINDEX_PATHS (lib/http/noindex-paths.ts),
// which lib/http/noindex-paths.test.ts checks.
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/profile/:path*",
    "/settings/:path*",
    "/items/:path*",
    "/collections/:path*",
    "/favorites/:path*",
    "/pinned/:path*",
    "/upgrade/:path*",
  ],
};
