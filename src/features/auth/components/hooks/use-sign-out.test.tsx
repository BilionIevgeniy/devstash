import { act, renderHook } from "../../../../../test/intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ok, type ActionResult } from "@/lib/errors/action-result";

const { signOutUser, leaveSession, fetchHasSession, toastError, toastDismiss } =
  vi.hoisted(() => ({
    signOutUser: vi.fn(),
    leaveSession: vi.fn(),
    fetchHasSession: vi.fn(),
    toastError: vi.fn(),
    toastDismiss: vi.fn(),
  }));
vi.mock("@/features/auth/actions/sign-in", () => ({ signOutUser }));
vi.mock("@/features/auth/components/leave-session", () => ({ leaveSession }));
vi.mock("@/features/auth/_internal/components/fetch-has-session", () => ({
  fetchHasSession,
}));
vi.mock("sonner", () => ({
  toast: { error: toastError, dismiss: toastDismiss },
}));

import { useSignOut } from "@/features/auth/components/hooks/use-sign-out";

function redirectError(): Error {
  return Object.assign(new Error("NEXT_REDIRECT"), {
    digest: "NEXT_REDIRECT;replace;/sign-in;307;",
  });
}

const FAILED =
  "Signing out failed. You may still be signed in. Please try again. If it keeps failing, reload the page";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useSignOut", () => {
  it("loads the homepage of the user's language as a new document", async () => {
    signOutUser.mockResolvedValue(ok());
    const { result } = renderHook(() => useSignOut(), { locale: "de" });

    await act(async () => result.current());

    expect(leaveSession).toHaveBeenCalledExactlyOnceWith("/de");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("leaves the same way when the page's re-render redirects", async () => {
    signOutUser.mockRejectedValue(redirectError());
    const { result } = renderHook(() => useSignOut());

    await act(async () => result.current());

    expect(leaveSession).toHaveBeenCalledExactlyOnceWith("/");
  });

  it("leaves after a failure when the session is over all the same", async () => {
    signOutUser.mockRejectedValue(new Error("network"));
    fetchHasSession.mockResolvedValue(false);
    const { result } = renderHook(() => useSignOut());

    await act(async () => result.current());

    expect(leaveSession).toHaveBeenCalledExactlyOnceWith("/");
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    ["the session is alive", () => fetchHasSession.mockResolvedValue(true)],
    [
      "nobody knows",
      () => fetchHasSession.mockRejectedValue(new TypeError("offline")),
    ],
  ])(
    "stays after a failure when %s, and says so until it is read",
    async (_, answer) => {
      signOutUser.mockRejectedValue(new Error("network"));
      answer();
      const { result } = renderHook(() => useSignOut());

      await act(async () => result.current());

      expect(leaveSession).not.toHaveBeenCalled();
      expect(toastError).toHaveBeenCalledExactlyOnceWith(
        FAILED,
        expect.objectContaining({ duration: Infinity, closeButton: true }),
      );
    },
  );

  it("does nothing on a second click while the first still asks, then can be tried again", async () => {
    const answer = Promise.withResolvers<boolean>();
    signOutUser.mockRejectedValueOnce(new Error("network"));
    toastError.mockReturnValue("toast-1");
    fetchHasSession.mockReturnValue(answer.promise);
    const { result } = renderHook(() => useSignOut());
    let first: Promise<void> | undefined;
    await act(async () => {
      first = result.current();
    });

    await act(async () => result.current());
    expect(signOutUser).toHaveBeenCalledOnce();

    await act(async () => {
      answer.resolve(true);
      await first;
    });
    signOutUser.mockResolvedValue(ok() satisfies ActionResult);
    await act(async () => result.current());

    expect(signOutUser).toHaveBeenCalledTimes(2);
    expect(toastDismiss).toHaveBeenCalledExactlyOnceWith("toast-1");
    expect(leaveSession).toHaveBeenCalledOnce();
  });

  it("counts for the tab: the menu of the drawer waits for the one of the sidebar", async () => {
    const pending = Promise.withResolvers<ActionResult>();
    signOutUser.mockReturnValue(pending.promise);
    const sidebar = renderHook(() => useSignOut());
    const drawer = renderHook(() => useSignOut());
    let first: Promise<void> | undefined;
    await act(async () => {
      first = sidebar.result.current();
    });

    await act(async () => drawer.result.current());

    expect(signOutUser).toHaveBeenCalledOnce();
    await act(async () => {
      pending.resolve(ok());
      await first;
    });
  });

  it("can be used again when the browser stayed after all (unsaved changes)", async () => {
    signOutUser.mockResolvedValue(ok());
    const { result } = renderHook(() => useSignOut());

    await act(async () => result.current());
    await act(async () => result.current());

    expect(leaveSession).toHaveBeenCalledTimes(2);
  });
});
