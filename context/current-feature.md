# Current Feature: A deleted custom type leaves the focus in its section

## Status

In Progress

## Goals

- A custom type deleted with the keyboard leaves the focus on the next type, the previous one, or the title of the section
- Two names that differ only in how an accent is composed are one name
- A create with a type that is gone says so in plain words
- `docs/item-types.md` describes the code of today

## Notes

Spec: `context/features/42.deleted-type-focus.md`. The plan was settled with `architecture-reviewer` (seven findings, all taken). `docs/modules.md`: `item-types` owns the types' settings section and names; no new module.

## Model

- Plan: opus (the contract of a shared dialog hook changes)
- Implementation: sonnet (known API, no new decision)
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
