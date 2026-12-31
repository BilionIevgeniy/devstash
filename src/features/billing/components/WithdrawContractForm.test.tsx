import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { describe, expect, it, vi } from "vitest";

import { render, screen } from "../../../../test/intl";
import { WithdrawContractForm } from "./WithdrawContractForm";

const { withdrawOwnContract, declareWithdrawal } = vi.hoisted(() => ({
  withdrawOwnContract: vi.fn(),
  declareWithdrawal: vi.fn(),
}));
vi.mock("@/features/billing/actions/withdrawal", () => ({
  withdrawOwnContract,
  declareWithdrawal,
}));

const DECLARED = {
  success: true,
  error: null,
  data: { declaredAt: "2026-12-31T09:00:00.000Z" },
};
const ACCOUNT = { name: "Ada Lovelace", email: "ada@example.com" };
const NAME = "Dein Name / Your name";
const CONFIRM = "Widerruf bestätigen / Confirm withdrawal";
const RECEIVED = "Widerruf eingegangen / Withdrawal received";

describe("WithdrawContractForm", () => {
  it("signed out: asks who, and moves to the record with its time", async () => {
    declareWithdrawal.mockResolvedValue(DECLARED);
    const user = userEvent.setup();
    render(<WithdrawContractForm account={null} />);

    await user.type(screen.getByLabelText(NAME), ACCOUNT.name);
    await user.type(screen.getByLabelText(/Email address/), ACCOUNT.email);
    await user.click(screen.getByRole("button", { name: CONFIRM }));

    expect(declareWithdrawal).toHaveBeenCalledWith(ACCOUNT);
    const heading = await screen.findByRole("heading", { name: RECEIVED });
    expect(heading).toHaveFocus();
    // Nobody promises an email to an address that may have no account.
    expect(screen.getByText(/If an account has this address/)).toBeVisible();
    expect(
      screen.getByText(/Received on December 31, 2026 at 10:00:00 AM/),
    ).toBeInTheDocument();
  });

  it("signed in: has the name to confirm and says where the receipt goes", async () => {
    withdrawOwnContract.mockResolvedValue(DECLARED);
    const user = userEvent.setup();
    render(<WithdrawContractForm account={ACCOUNT} />);

    expect(screen.queryByLabelText(/Email address/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/acknowledgement goes to ada@example.com/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: CONFIRM }));

    expect(withdrawOwnContract).toHaveBeenCalledWith({ name: ACCOUNT.name });
    expect(
      await screen.findByText("E-Mail / Email: ada@example.com"),
    ).toBeInTheDocument();
  });

  it("keeps the name and says a failure in both languages", async () => {
    withdrawOwnContract.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(<WithdrawContractForm account={ACCOUNT} />);

    await user.clear(screen.getByLabelText(NAME));
    await user.type(screen.getByLabelText(NAME), "Ada L.");
    await user.click(screen.getByRole("button", { name: CONFIRM }));

    expect(await screen.findByRole("alert")).toHaveTextContent(" / ");
    expect(screen.getByLabelText(NAME)).toHaveValue("Ada L.");
  });

  it("does not pull the focus back when the page returns from hidden", async () => {
    withdrawOwnContract.mockResolvedValue(DECLARED);
    const user = userEvent.setup();
    const page = (mode: "visible" | "hidden") => (
      <>
        <button>elsewhere</button>
        <Activity mode={mode}>
          <WithdrawContractForm account={ACCOUNT} />
        </Activity>
      </>
    );
    const { rerender } = render(page("visible"));
    await user.click(screen.getByRole("button", { name: CONFIRM }));
    await screen.findByRole("heading", { name: RECEIVED });

    await user.click(screen.getByRole("button", { name: "elsewhere" }));
    rerender(page("hidden"));
    rerender(page("visible"));

    expect(screen.getByRole("button", { name: "elsewhere" })).toHaveFocus();
  });
});
