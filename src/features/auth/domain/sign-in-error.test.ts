import { describe, expect, it } from "vitest";

import {
  GITHUB_EMAIL_UNVERIFIED_ERROR,
  SESSION_ENDED_ERROR,
  signInErrorCode,
} from "@/features/auth/domain/sign-in-error";

describe("signInErrorCode", () => {
  it.each([
    ["CredentialsSignin", "invalidCredentials"],
    ["OAuthAccountNotLinked", "oauthAccountNotLinked"],
    // Cancel on GitHub, and a callback opened without its cookies.
    ["OAuthCallbackError", "githubSignInFailed"],
    ["Configuration", "githubSignInFailed"],
    [GITHUB_EMAIL_UNVERIFIED_ERROR, "githubEmailUnverified"],
    [SESSION_ENDED_ERROR, "sessionEnded"],
  ])("names %s", (error, code) => {
    expect(signInErrorCode(error)).toBe(code);
  });

  it.each(["AccessDenied", "toString", "<script>"])(
    "answers the general code for %s",
    (error) => {
      expect(signInErrorCode(error)).toBe("generic");
    },
  );

  it("reads the first of a repeated parameter", () => {
    expect(signInErrorCode(["SessionEnded", "x"])).toBe("sessionEnded");
  });

  it.each([undefined, "", []])("has no code without an error (%j)", (error) => {
    expect(signInErrorCode(error)).toBeUndefined();
  });
});
