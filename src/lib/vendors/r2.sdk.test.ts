import { describe, expect, it, vi } from "vitest";

import { signPutUrl } from "@/lib/vendors/r2";

// Against the real SDK, which signs without a network: its defaults decide what
// ends up in the URL, and a mock would not show a change of them.
vi.stubEnv("R2_ACCOUNT_ID", "account");
vi.stubEnv("R2_ACCESS_KEY_ID", "key");
vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
vi.stubEnv("R2_BUCKET_NAME", "bucket");
vi.stubEnv("R2_ENDPOINT", "");

describe("signPutUrl", () => {
  it("binds the type and the length, and claims no checksum of a body it has not seen", async () => {
    const url = new URL(
      await signPutUrl("users/u1/a.pdf", "application/pdf", 10, 600),
    );

    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(
      [...url.searchParams.keys()].filter((name) => /checksum/i.test(name)),
    ).toEqual([]);
  });
});
