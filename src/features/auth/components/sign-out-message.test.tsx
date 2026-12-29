import { act, render, screen } from "../../../../test/intl";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

const { signOutUser, fetchHasSession } = vi.hoisted(() => ({
  signOutUser: vi.fn(),
  fetchHasSession: vi.fn(),
}));
vi.mock("@/features/auth/actions/sign-in", () => ({ signOutUser }));
vi.mock("@/features/auth/components/leave-session", () => ({
  leaveSession: vi.fn(),
}));
vi.mock("@/features/auth/_internal/components/fetch-has-session", () => ({
  fetchHasSession,
}));

import { AppToaster } from "@/components/common/providers/AppToaster";
import { useSignOut } from "@/features/auth/components/hooks/use-sign-out";

function SignOut() {
  const signOut = useSignOut();
  return <button onClick={() => void signOut()}>Sign out</button>;
}

// With the real toaster: Sonner takes a dismissed toast away some frames and
// 200 ms later, and the message of a quick second failure must outlive that.
it("still says so after a second failure that came at once", async () => {
  signOutUser.mockRejectedValue(new Error("network"));
  fetchHasSession.mockResolvedValue(true);
  const user = userEvent.setup();
  render(
    <>
      <SignOut />
      <AppToaster />
    </>,
  );
  const button = screen.getByRole("button", { name: "Sign out" });

  await user.click(button);
  await screen.findByText(/You may still be signed in/);
  // The second failure lands between the dismiss and the removal.
  signOutUser.mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
    throw new Error("network");
  });
  await user.click(button);
  await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

  expect(screen.getAllByText(/You may still be signed in/)).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: "Close notification" }),
  ).toBeInTheDocument();
});
