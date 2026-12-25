# 0040. A signed-out § 312k declaration is stored before its answer

- Status: accepted
- Date: 2026-12-25
- Amends: [ADR 0032](0032-consumer-flow.md) ("No declaration table", failures of the deferred work), [ADR 0030](0030-daily-cron-and-retention.md) (a fifth job)

## Context

The signed-out cancellation answers first and works in `after()`, so its timing does not tell whether an address has an account (ADR 0032). `after()` is best-effort: it runs in the same process and is not retried. Measured on `a8f780c`: a process killed after the answer loses the declaration with no log, no Sentry event and no operator notice, while the consumer's screen shows the record. That breaks "a consumer's cancellation must never be lost to our outage".

Three goals pull against each other: an answer whose timing reveals nothing, a declaration that is never lost, and no table of strangers' personal data.

## Options

1. **Work inside the request.** Nothing to store, but the answer of an address with a contract would take the time of Stripe and the emails.
2. **A queue** (Upstash QStash, Vercel Queues). Retries within minutes, for one more vendor or service that holds the same personal data.
3. **A row in Postgres**, written before the answer and deleted when the work is done, with the daily cron for what is left.

## Decision

Option 3, `CancellationDeclaration`, owned by `billing`.

- **What is stored:** the email, the name, the kind, the language and the time, and the reason only for a cancellation for good cause. The insert looks up no account, so it takes the same path for every address. A refused request stores nothing. When the insert fails, the consumer sees an error and sends again: a record on screen with nothing behind it is the loss this removes.
- **No encryption by the app.** Neon encrypts its storage, and the row normally lives for seconds. A key in the same environment would protect against little more.
- **The steps are in the row.** Before the call to Stripe it is marked with the account and the subscription; then come the effect with the end of the term, the confirmation and the operator's notice. A later run goes on from there, and goes by the marked account and subscription, never by the address again. A marked contract that ends now was ended by this declaration, so it is confirmed; an unmarked one that is ending already is not.
- **One worker at a time.** A worker claims the row with one conditional update that sets a lease of 5 minutes, longer than the 60 seconds either function may live. Every later write names that lease. A failed run keeps its lease, so a cron delivered twice does not use up the next attempt; a failure less than 5 minutes before the daily run therefore waits a day more.
- **Two attempts**, counted at the claim so that a killed run counts: the one after the answer and one of the daily job. Then the operator gets the declaration to finish by hand. The cron leaves the row alone from then on.
- **Delivery at least once.** Each email has an idempotency key of the row and the step. Resend keeps a key for 24 hours, so an email repeated later than that can arrive twice.
- **One confirmation per contract.** The declaration that ended the contract takes the mark from the others for the same subscription, in the same transaction. They then find it already ending, so the form still cannot flood a holder.
- **A contract ordered after the declaration** is not touched. The order is known by the time of its consent, which is set when Checkout opens: who opens Checkout, declares and then pays loses that contract at the end of its term. Accepted as rare.
- **A contract that ended before a late run** counts as already ending when its term ran on after the declaration: a good cause still reaches the operator, an ordinary declaration is not confirmed, since it ended nothing.
- **A contract resumed before a late run.** When the process died between Stripe's answer and its record, and the holder resumed the contract in the portal since, the next run ends it again: the row cannot tell this from a call that never reached Stripe. The confirmation tells the holder. Accepted as rare.

### Retention

A finished declaration is deleted at once. One handed to the operator is deleted 30 days after the hand-over (`HANDED_OVER_DAYS`). A hand-over whose email never goes out has no end: it is tried and logged as an error every day, since deleting it would lose the declaration.

The row has no relation to `User`. A declaration left open stays when its account is deleted, until it is finished or its 30 days are over.

## Consequences

- A declaration a lost instance left open is finished by the next daily run, normally within about 25 hours. One that fails there too reaches the operator in that run. Whether this is still "unverzüglich" (§ 312k (4) BGB) is on the lawyer's list. The operator no longer hears of the first failure by email; Sentry does.
- An email send now ends after 10 seconds, for every caller: the SDK has no limit, and one stalled send would have taken the time of every later cron job.
- The privacy notice and the processing record name the table, its purpose and its retention.
