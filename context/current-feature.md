# Current Feature: The editor does not judge a fragment

## Status

In Progress

## Goals

- A valid TSX snippet has no red underline in the edit form and no greyed-out code in the read view; no diagnostics in any language
- Suggestions while typing stay
- Looking at a TypeScript or JavaScript snippet starts no TypeScript worker

## Notes

Spec: `context/features/46.editor-does-not-judge-a-fragment.md`.

## Model

- Plan: opus (a known API with no new decision is Sonnet; the session is Opus already)
- Implementation: sonnet or the session's model
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
