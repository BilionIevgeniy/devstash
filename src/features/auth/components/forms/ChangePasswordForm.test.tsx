import { render, screen, waitFor } from "../../../../../test/intl";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "@/features/auth/domain/password-reset";
import type { AuthActionState } from "@/features/auth/types";

const { changePassword, signOutAfterPasswordChange, rethrow, leaveSession } =
  vi.hoisted(() => ({
    changePassword: vi.fn(),
    signOutAfterPasswordChange: vi.fn(),
    rethrow: vi.fn(),
    leaveSession: vi.fn(),
  }));
vi.mock("@/features/auth/_internal/actions/account", () => ({
  changePassword,
  signOutAfterPasswordChange,
}));
vi.mock("next/navigation", () => ({
  unstable_isUnrecognizedActionError: () => false,
  unstable_rethrow: rethrow,
}));
vi.mock("@/features/auth/components/leave-session", () => ({ leaveSession }));

import { ChangePasswordForm } from "@/features/auth/components/forms/ChangePasswordForm";
import { expectPending, expectReady } from "../../../../../test/pending";

const SUCCESS: AuthActionState = { success: true, data: null, error: null };
const WRONG_PASSWORD: AuthActionState = {
  success: false,
  data: null,
  error: "incorrectCurrentPassword",
};

afterEach(() => {
  vi.restoreAllMocks();
});

interface Typed {
  current?: string;
  next?: string;
  confirm?: string;
}

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  { current = "old-password-1", next = "new-password-1", confirm }: Typed = {},
) {
  await user.type(screen.getByLabelText("Current password"), current);
  await user.type(screen.getByLabelText("New password"), next);
  await user.type(
    screen.getByLabelText("Confirm new password"),
    confirm ?? next,
  );
  await user.click(screen.getByRole("button", { name: "Update password" }));
}

describe("ChangePasswordForm", () => {
  it("shows the error from the action and keeps every typed field", async () => {
    changePassword.mockResolvedValue(WRONG_PASSWORD);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Current password is incorrect",
    );
    expect(screen.getByLabelText("Current password")).toHaveValue(
      "old-password-1",
    );
    expect(screen.getByLabelText("New password")).toHaveValue("new-password-1");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue(
      "new-password-1",
    );
    expectReady(screen.getByRole("button", { name: "Update password" }));
    expect(signOutAfterPasswordChange).not.toHaveBeenCalled();
  });

  it("asks for three password fields the browser can manage", () => {
    render(<ChangePasswordForm />);

    const current = screen.getByLabelText("Current password");
    const next = screen.getByLabelText("New password");
    const confirm = screen.getByLabelText("Confirm new password");

    for (const input of [current, next, confirm]) {
      expect(input).toHaveAttribute("type", "password");
      expect(input).toBeRequired();
    }
    expect(current).toHaveAttribute("autocomplete", "current-password");
    for (const input of [next, confirm]) {
      expect(input).toHaveAttribute("autocomplete", "new-password");
      expect(input).toHaveAttribute("minlength", String(MIN_PASSWORD_LENGTH));
      expect(input).toHaveAttribute("maxlength", String(MAX_PASSWORD_LENGTH));
    }
  });

  it("sends the three passwords to the action", async () => {
    changePassword.mockResolvedValue(WRONG_PASSWORD);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);
    await screen.findByRole("alert");

    expect(changePassword).toHaveBeenCalledExactlyOnceWith({
      currentPassword: "old-password-1",
      newPassword: "new-password-1",
      confirmPassword: "new-password-1",
    });
  });

  it("catches a mismatch before the action and keeps the fields", async () => {
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user, { confirm: "another-password" });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Passwords do not match",
    );
    const confirm = screen.getByLabelText("Confirm new password");
    expect(confirm).toHaveFocus();
    expect(confirm).toBeInvalid();
    expect(confirm).toHaveAccessibleDescription("Passwords do not match");
    expect(changePassword).not.toHaveBeenCalled();
    expect(signOutAfterPasswordChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Confirm new password")).toHaveValue(
      "another-password",
    );
  });

  it("disables the button and says so while the change runs", async () => {
    const pending = Promise.withResolvers<AuthActionState>();
    changePassword.mockReturnValue(pending.promise);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    expectPending(
      await screen.findByRole("button", { name: "Updating password…" }),
    );
    pending.resolve(WRONG_PASSWORD);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expectReady(screen.getByRole("button", { name: "Update password" }));
  });

  it("takes the old error away while a new attempt runs, so the next one is announced", async () => {
    changePassword.mockResolvedValueOnce(WRONG_PASSWORD);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);
    await fillAndSubmit(user);
    await screen.findByRole("alert");

    const pending = Promise.withResolvers<AuthActionState>();
    changePassword.mockReturnValue(pending.promise);
    await user.click(screen.getByRole("button", { name: "Update password" }));

    await screen.findByRole("button", { name: "Updating password…" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    pending.resolve(WRONG_PASSWORD);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("signs out, then loads the sign-in page that confirms the change, locked until then", async () => {
    changePassword.mockResolvedValue(SUCCESS);
    signOutAfterPasswordChange.mockResolvedValue(SUCCESS);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledExactlyOnceWith(
        "/sign-in?notice=password-changed",
      ),
    );
    expect(signOutAfterPasswordChange).toHaveBeenCalled();
    expectPending(screen.getByRole("button", { name: "Updating password…" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("empties the fields once the password is changed", async () => {
    changePassword.mockResolvedValue(SUCCESS);
    signOutAfterPasswordChange.mockResolvedValue(SUCCESS);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(screen.getByLabelText("New password")).toHaveValue(""),
    );
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue("");
  });

  it("leaves for sign-in even when the sign-out fails after the password changed", async () => {
    changePassword.mockResolvedValue(SUCCESS);
    signOutAfterPasswordChange.mockRejectedValue(new Error("network"));
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledExactlyOnceWith(
        "/sign-in?notice=password-changed",
      ),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("leaves for sign-in when the session is already over, with nothing of the user left", async () => {
    changePassword.mockResolvedValue({
      success: false,
      data: null,
      error: "signedOut",
    });
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledExactlyOnceWith("/sign-in"),
    );
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("leaves the same way when the page's re-render redirects, never as a soft navigation", async () => {
    changePassword.mockResolvedValue(SUCCESS);
    signOutAfterPasswordChange.mockRejectedValue(new Error("NEXT_REDIRECT"));
    rethrow.mockImplementation((error: unknown) => {
      throw error;
    });
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledExactlyOnceWith(
        "/sign-in?notice=password-changed",
      ),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a generic error when the action rejects, after Next had a look at it", async () => {
    const failure = new Error("network");
    changePassword.mockRejectedValue(failure);
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    await fillAndSubmit(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
    expect(rethrow).toHaveBeenCalledWith(failure);
  });
});
