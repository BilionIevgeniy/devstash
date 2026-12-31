import { describe, expect, it } from "vitest";

import { isServedAuthPath } from "@/features/auth/domain/auth-route";

describe("isServedAuthPath", () => {
  it("lets the paths of our own flows through", () => {
    for (const path of [
      "session",
      "csrf",
      "providers",
      "signin",
      "signout",
      "signin/github",
      "callback/github",
      "callback/credentials",
    ]) {
      expect(isServedAuthPath(`/api/auth/${path}`), path).toBe(true);
    }
  });

  it("refuses a provider we do not have, and a callback of none", () => {
    for (const path of [
      "callback",
      "callback/",
      "callback/google",
      "signin/google",
      "callback/GitHub",
      "callback/undefined",
    ]) {
      expect(isServedAuthPath(`/api/auth/${path}`), path).toBe(false);
    }
  });
});
