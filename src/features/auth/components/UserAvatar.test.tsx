import { describe, expect, it } from "vitest";

import { UserAvatar } from "@/features/auth/components/UserAvatar";

import { render, screen } from "../../../../test/intl";

// Half a character in the text is a hydration error on the live page.
describe("the letters of UserAvatar", () => {
  it("are whole characters of the name", () => {
    render(<UserAvatar name="😀 Max" email="max@example.com" />);
    expect(screen.getByText("😀M")).toBeInTheDocument();
  });

  it("come from the email when there is no name", () => {
    render(<UserAvatar name=" " email="😀@example.com" />);
    expect(screen.getByText("😀")).toBeInTheDocument();
  });

  it("are a question mark when there is neither", () => {
    render(<UserAvatar />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });
});
