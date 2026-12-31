import type { NextRequest } from "next/server";
import { probeError, readProbeSecrets } from "../probe";

// A promise that rejects with nobody listening: no route, render or action
// fails, so it reaches neither onRequestError nor a catch of ours.
export function GET(request: NextRequest): Response {
  void Promise.reject(
    probeError("Rejected", readProbeSecrets(request.nextUrl.searchParams)),
  );
  return new Response(null, { status: 204 });
}
