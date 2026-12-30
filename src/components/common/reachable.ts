import "client-only";

// The routes a user left stay in the document, hidden (React's <Activity>, ADR
// 0037). What searches the whole document meets their elements too, and
// `isConnected` is true for them.

/**
 * Whether the element is on the page the user sees: neither detached nor
 * inside something with `display: none`. Not `checkVisibility()`, which Safari
 * has only from 17.4.
 */
export function isDisplayed(element: Element): boolean {
  if (!element.isConnected) return false;
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).display === "none") return false;
  }
  return true;
}

/**
 * Gives the element the focus and says whether it took it: a hidden, inert or
 * disabled one does nothing on `focus()`, and says nothing either. Not for an
 * element that hands the focus on to another.
 */
export function tryFocus(
  element: HTMLElement | null | undefined,
  options?: FocusOptions,
): boolean {
  if (!element) return false;
  element.focus(options);
  return element.ownerDocument.activeElement === element;
}
