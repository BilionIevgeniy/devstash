import { beforeEach, describe, expect, it, vi } from "vitest";

import { signInWithGitHub } from "@/features/auth/actions/sign-in";

const { signIn, signOut, getSignedInUserId } = vi.hoisted(() => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  getSignedInUserId: vi.fn(),
}));

vi.mock("next-auth", () => ({
  AuthError: class AuthError extends Error {},
  CredentialsSignin: class CredentialsSignin extends Error {},
}));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/features/auth/nextauth/auth", () => ({ signIn, signOut }));
vi.mock("@/features/auth/nextauth/session", () => ({ getSignedInUserId }));
vi.mock("@/lib/vendors/rate-limit", () => ({
  getIpRateLimitStatus: vi.fn(),
  getRateLimitStatus: vi.fn(),
}));

function form(callbackUrl: string): FormData {
  const data = new FormData();
  data.set("callbackUrl", callbackUrl);
  return data;
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("signInWithGitHub", () => {
  it("ends what is left of a dead session before the flow, with the same address", async () => {
    getSignedInUserId.mockResolvedValue(null);

    await signInWithGitHub(form("/items/notes"));

    expect(signOut).toHaveBeenCalledExactlyOnceWith({
      redirect: false,
      redirectTo: "/items/notes",
    });
    expect(signIn).toHaveBeenCalledExactlyOnceWith("github", {
      redirectTo: "/items/notes",
    });
    expect(signOut).toHaveBeenCalledBefore(signIn);
  });

  it("leaves a live session alone: the callback decides whose it is", async () => {
    getSignedInUserId.mockResolvedValue("user-1");

    await signInWithGitHub(form("/items/notes"));

    expect(signOut).not.toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledOnce();
  });
});
