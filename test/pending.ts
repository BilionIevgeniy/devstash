import { expect } from "vitest";

// A button that waits for its request is aria-disabled and keeps the focus
// (`pending` of Button). `toBeDisabled` and `toBeEnabled` read the native
// attribute only, so they say nothing about it.
export function expectPending(button: HTMLElement) {
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).not.toBeDisabled();
}

/** Neither waiting nor unavailable. */
export function expectReady(button: HTMLElement) {
  expect(button).not.toHaveAttribute("aria-disabled", "true");
  expect(button).toBeEnabled();
}
