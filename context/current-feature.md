# Current Feature: Lint guards that match the rulebook

## Status

In Progress

## Goals

- The pure-domain checks cover `features/*/_internal/domain/`
- Domain files are checked for clock, randomness, env and I/O (`no-restricted-globals`, `no-restricted-syntax`)
- Hooks of `components/common/hooks` and `app/**/_components/hooks` import no `.tsx`
- `eslint.config.test.ts` proves each guard with one violation and one allowed case
- The docs that list the lint checks name exactly what is checked; `docs/arc42-lite.md` up to date

## Notes

- Spec: `context/features/29.lint-guard-gaps.md`
- Plan reviewed by `architecture-reviewer` (OK with changes, all five findings taken: globals ban for I/O, app hooks, an automated test instead of a hand proof, ADRs left unedited, one message)
- Dependabot PR #67 (Storybook 11) is red and stays out of this feature

## Model

- Plan: opus (a change to a lint rule)
- Implementation: opus (a change to a lint rule)
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
