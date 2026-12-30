import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { isDisplayed, tryFocus } from "@/components/common/reachable";

function Pages() {
  return (
    <>
      <main>
        <button type="button">shown</button>
        <button type="button" disabled>
          off
        </button>
      </main>
      <div style={{ display: "none" }}>
        <p>
          <button type="button">left</button>
        </p>
      </div>
    </>
  );
}

const button = (name: string) => screen.getByText<HTMLElement>(name);

describe("isDisplayed", () => {
  it("knows an element of a hidden page, however deep", () => {
    render(<Pages />);

    expect(isDisplayed(button("shown"))).toBe(true);
    expect(isDisplayed(button("left"))).toBe(false);
  });

  it("knows an element that has left the document", () => {
    const { unmount } = render(<Pages />);
    const shown = button("shown");
    unmount();

    expect(isDisplayed(shown)).toBe(false);
  });
});

describe("tryFocus", () => {
  it("says whether the element took the focus", () => {
    render(<Pages />);

    expect(tryFocus(button("shown"))).toBe(true);
    expect(button("shown")).toHaveFocus();
    expect(tryFocus(button("left"))).toBe(false);
    expect(tryFocus(button("off"))).toBe(false);
    expect(tryFocus(null)).toBe(false);
    expect(button("shown")).toHaveFocus();
  });
});
