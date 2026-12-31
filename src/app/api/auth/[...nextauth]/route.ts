import type { NextRequest } from "next/server";

import { isServedAuthPath } from "@/features/auth/domain/auth-route";
import { handlers } from "@/features/auth/nextauth/auth";
import { NO_STORE } from "@/lib/http/api-response";

function handle(
  request: NextRequest,
  handler: (request: NextRequest) => Promise<Response>,
): Response | Promise<Response> {
  return isServedAuthPath(request.nextUrl.pathname)
    ? handler(request)
    : new Response(null, { status: 404, headers: NO_STORE });
}

export function GET(request: NextRequest) {
  return handle(request, handlers.GET);
}

export function POST(request: NextRequest) {
  return handle(request, handlers.POST);
}
