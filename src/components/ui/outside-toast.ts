interface OutsideEvent {
  detail: { originalEvent: Event };
  preventDefault: () => void;
}

// For `onInteractOutside` of a dialog or sheet. A toast lies outside it for
// Radix, so a click on the toast, also on its close button, would close the
// dialog and drop what was typed in it.
export function keepOpenForToast(event: OutsideEvent): void {
  const { target } = event.detail.originalEvent;
  if (target instanceof Element && target.closest("[data-sonner-toaster]")) {
    event.preventDefault();
  }
}
