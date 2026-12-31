# 0043. A withdrawal is followed until it is settled, and the open form changes no contract

- Status: accepted
- Date: 2026-12-31
- Amends: [ADR 0042](0042-right-of-withdrawal.md) (what a withdrawal from the open form does, how long it is stored, steps 4 and 5 of the runbook), [ADR 0040](0040-stored-cancellation-declaration.md) (when a declaration is deleted)

## Context

ADR 0042 let a withdrawal stop the renewal at once, also one from the open form, which anyone who knows an address can fill in. And it deleted the withdrawal once its emails were out: from then on only the operator's mailbox knew of a refund that is due within fourteen days (§ 357 (1) BGB).

## Decision

### The open form changes nothing

A withdrawal from the open form that finds a contract is recorded as `untouched`: no call to Stripe. It is taken, stored with its time, acknowledged, and given to the operator, who asks the holder first. Taking a declaration and changing a contract are two steps with two proofs. A holder who is signed in has given that proof, so their withdrawal still stops the renewal at once.

The signed-out cancellation (§ 312k BGB) keeps acting at once (ADR 0032). It is effective when it arrives, its confirmation must name the end of the contract at once (§ 312k (4)), and it can be undone in the portal. That is a trade-off and not an oversight; it stays on the lawyer's list.

### Open until settled

- After its emails a withdrawal that names a contract stays in `CancellationDeclaration`, with `settleBy`, fourteen days after the declaration, and with the ids of the customer and the subscription, since the subscription row goes with the account
- It gets `handedOverAt` in the same write: every worker leaves such a row alone, also one of an older deployment after a rollback
- The daily job looks at the open rows last, with the time the declarations have left. **Settled** is what has ended and was refunded: no subscription row names the subscription any more, and Stripe lists a refund of that customer since the declaration (`refunds.list`, one read for all; `succeeded` or `pending`). It is deleted
- What is not settled goes into **one reminder** to the operator: from seven days before `settleBy` (or three days before a renewal nobody has stopped, if that is earlier), every third day and on the last one, until seven days after. A late one is also an error in the log, so Sentry has it
- **Closing by hand:** when nothing is owed (too late, or never sent by the holder), the operator sets the metadata `withdrawalClosed` of the subscription in Stripe to the id of the declaration, several with commas between. The next reminder finds it and deletes the row
- Stripe not answering means "unknown": nothing is deleted, and the reminder says so
- A row nobody settles or closes is deleted 30 days after the hand-over, like every other (`purgeHandedOver`), about nine days after its last reminder

### Runbook, instead of steps 4 and 5 of ADR 0042

4. In time: cancel the subscription immediately and refund the payment by `refundBy`, both in Stripe. The case closes itself with the next daily run
5. Not in time, or not the holder's: answer, and set `withdrawalClosed` on the subscription to the id in the email

## Accepted

- A refund counts by customer and time, not by its amount. Whether the share kept is right is the operator's work
- A pending refund counts as made. One that fails later is told by Stripe, not by us
- A withdrawal that met no contract, or one already over in Stripe, is told once and not followed: there is no id to follow
- An outage of the cron longer than the reminders' window hides an open case. The run itself is watched

## Consequences

- Three columns, empty by default. An older deployment does not touch the open rows and purges them after 30 days. One trap before a rollback, beside the one of ADR 0042: a row with `effect = 'untouched'` and no `handedOverAt` still has an email to send, and older code would tell the holder that the renewal is stopped
- The withdrawal's name, email and time are now stored for up to 30 days after the hand-over to the operator where it was seconds. The privacy notice and the processing record say so
- To be confirmed in Stripe's test mode before live (`context/todo-before-live.md`): that a refund of a subscription payment carries its customer, also after the customer was deleted
