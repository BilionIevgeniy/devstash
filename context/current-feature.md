# Current Feature: A sign-out that failed says so

## Status

In Progress

## Goals

- A failed sign-out leaves the page only when the session is really over
- Otherwise it says so where the person sees it, and can be tried again
- The other ways a session ends are checked for the same fault

## Notes

Spec: `context/features/35.failed-sign-out.md`. No migration, no new dependency.

## Model

- Plan: opus (auth)
- Implementation: opus (auth)
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
