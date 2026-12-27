import "client-only";

// Moves the focus to what an answer brought, but only from the button that
// asked for it, or from around it (Safari does not focus a clicked button): a
// user who went on typing keeps their place.
export function takeFocusFrom(
  button: HTMLElement | null,
  target: HTMLElement | null | undefined,
): void {
  if (button && document.activeElement?.contains(button)) target?.focus();
}
