# Current Feature: The right of withdrawal lasts, and it has its button

## Status

In Progress

## Goals

- The order step, the terms, the withdrawal information and the emails say that the right of withdrawal lasts 14 days
- `/vertrag-widerrufen` takes a withdrawal (§ 356a BGB) signed in and signed out, records it on screen and acknowledges it by email
- A withdrawal stops the renewal at once and reaches the operator, who refunds
- An older order is still confirmed with the terms it accepted

## Notes

Spec: `context/features/48.right-of-withdrawal.md`. One expand-only migration: `CancellationDeclaration.signedIn`.

## Model

- Plan: opus (billing)
- Implementation: opus
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
