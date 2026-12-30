# Current Feature: The next page of an endless list is asked for before its end

## Status

In Progress

## Goals

- The next page of `/favorites` is asked for 400 px before the end of the list comes into view
- A dom and an e2e test fail without the fix
- ADR 0025 names the root and its cost; `docs/performance.md` and ADR 0034 name whose INP and CLS are logged

## Notes

- Spec: `context/features/43.next-page-before-the-end.md`

## Model

- Plan: opus (a known API with no new decision; the root cause needed measuring)
- Implementation: sonnet or the session's model
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
