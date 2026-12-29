# Current Feature: Dead ends of the GitHub sign-in

## Status

In Progress

## Goals

- The GitHub button ends a dead session before the flow starts, so the first click signs in
- The guard against linking an account to another user's session stays and names the true reason
- Auth.js's errors show on the sign-in page, not on its own page
- A cancelled GitHub sign-in is a log line, not a Sentry event

## Notes

Spec: `context/features/34.github-sign-in-dead-ends.md`. No migration, no new dependency.

## Model

- Plan: opus (auth)
- Implementation: opus (auth)
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
