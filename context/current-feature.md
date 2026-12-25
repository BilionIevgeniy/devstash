# Current Feature: Toasts wait for the edit form to close

## Status

In Progress

## Goals

- "Item saved" shows only after the edit form has closed (the commit that brings the read view), never while the form is on screen
- "Prompt updated" shows only after the saved prompt is on screen
- One hook with no feature knowledge in `components/common/hooks/` holds the rule: a toast queued in a transition shows after that transition's commit, or at once when its component is gone
- Regression tests that fail on `83035d8` and pass after the fix; the hook's own test
- The rulebooks name the hook (shared building blocks, hooks list, the UI/UX rule)

## Notes

- Spec: `context/features/30.edit-toast-after-close.md`
- A dom test records the Save button on screen when `toast.success` is called; in the production build the toast is visible 21–26 ms before the form goes (54–68 ms at 4× CPU), while the create dialog closes first
- The create dialog's fix (toast in `onCloseAutoFocus`) is the reference; the hosts of `onSaved` are `ItemDetailView` and `useItemSheet` (which ignores a save of an item no longer open)

## Model

- Plan: sonnet — "Cosmetic work, a text, a color, a known API with no new decision" (a client hook, no route, action or data flow)
- Implementation: sonnet — same row
- architecture-reviewer: opus — every row

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
