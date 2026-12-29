import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchHasSession } from "@/features/auth/_internal/components/fetch-has-session";

function answer(body: BodyInit, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(body, { status })),
  );
}

const read = () => fetchHasSession(new AbortController().signal);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchHasSession", () => {
  it("knows a session by its user", async () => {
    answer(JSON.stringify({ user: { id: "user-1" }, expires: "2027-01-01" }));
    await expect(read()).resolves.toBe(true);
  });

  it("knows a guest by the body null", async () => {
    answer("null");
    await expect(read()).resolves.toBe(false);
  });

  it.each([
    ["a server error", '{"message":"broken"}', 500],
    ["a page of somebody else", "<html></html>", 200],
    ["a body with no user", "{}", 200],
  ])("does not know from %s", async (_, body, status) => {
    answer(body, status);
    await expect(read()).rejects.toThrow();
  });
});
