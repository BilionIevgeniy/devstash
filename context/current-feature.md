# Current Feature: A § 312k declaration that survives a lost instance

## Status

In Progress

## Goals

- A signed-out § 312k declaration is stored in Postgres after the limit check and before the answer; a refused request stores nothing, and an insert that fails answers with an error
- A declaration whose `after()` work never ran, or stopped between Stripe's answer and the write of the step, is finished by the next daily cron run: the subscription ends with the term, the holder gets the confirmation, the operator the notice of a cancellation for good cause
- A contract that was already ending gets no confirmation; a step already done is not done again
- A row is worked on by one worker at a time (a lease); a row that keeps failing goes to the operator once and is then left alone
- The answer still takes the same time for an address with an account and for one without (measured)
- The privacy record, the Datenschutz notice (en, de), the ADRs, the guide and the lawyer's list say what is stored, why and for how long

## Notes

Spec: `context/features/31.durable-312k-declaration.md`. Non-goals: the signed-in cancellation, the `after()` emails of registration, verification and password reset.

## Model

- Plan: opus (a Prisma migration, billing)
- Implementation: opus (a Prisma migration, billing)
- `architecture-reviewer`: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
