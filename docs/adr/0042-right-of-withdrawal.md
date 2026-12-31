# 0042. The right of withdrawal stays, and it has a function of its own

- Status: accepted
- Date: 2026-12-31
- Amends: [ADR 0032](0032-consumer-flow.md) (the consent of § 356 (5), good cause signed in), [ADR 0040](0040-stored-cancellation-declaration.md) (whose declarations are stored), and corrects the list of [ADR 0014](0014-launch-mode.md) ("the waiver for digital services")

This is the design and our reading of the law, checked against the sources below on 2026-12-31. It is not legal advice: a lawyer checks it before live mode (`context/todo-before-live.md`).

## Context

ADR 0032 let a customer order only with a consent that ended their right of withdrawal when Pro started. That was wrong twice:

- **Pro is a digital service, not digital content.** § 327 (2) BGB calls a service that lets a consumer create, process, store or reach data a digital service. The right to withdraw from digital content ends when the delivery begins with the consumer's consent (§ 356 (6) BGB). From a paid service it ends only when the service has been provided in full (§ 356 (5) no. 2 BGB), and a subscription that runs is not. The CJEU decided so for streaming subscriptions on 9 July 2026 (C-234/25, Sky Österreich): where the offer is a digital service, the right cannot be excluded, and the provider is paid for the time used
- **The withdrawal function was missing.** Since 19 June 2026 § 356a BGB asks for one wherever a contract is concluded through an online interface

A wrong text costs the seller too: the period does not begin before the consumer is informed as the law asks (§ 356 (3) BGB), so it can last a year longer (§ 356 (4)).

## Options

For what the order step asks:

1. **Keep the waiver.** It does not hold, and it misleads.
2. **Begin the service only after fourteen days.** Lawful, and nobody would buy it.
3. **Ask for the start, keep the right.** The customer asks us to begin at once, and pays for the time used if they withdraw (§ 357a (2) BGB).

For what a withdrawal does:

1. **End the subscription and refund automatically.** Quick, but anyone who knows an address can fill in the open form, and unlike a cancellation this cannot be undone.
2. **Stop the renewal at once, and let the operator end and refund** within the fourteen days of § 357 (1) BGB.

## Decision

Option 3 and option 2.

### Texts and order step

- The second box asks for the immediate start and says that the right stays (`startNow`). Without it an order is refused, as before
- The withdrawal information follows the statutory model (Anlage 1 of the EGBGB) with its passages for a service begun on request and for the withdrawal function
- `TERMS_VERSION` is `2026-12-31`. The texts of `2026-11-18` are in `lib/legal/terms-archive/`, and an order made under them is confirmed with its own words (`waivesWithdrawal`), the same email character for character, since Resend's idempotency key goes with the payload
- `withdrawalWaiverAt`, the column and the key in Stripe's metadata, keeps its name: running subscriptions carry it. The version of the terms says what was agreed at that time

### The function

- "Vertrag widerrufen" stands beside "Verträge hier kündigen" in the footer of every page and on the sign-in cards. `/vertrag-widerrufen` asks for the name and, signed out, the email of the account; signed in, the session names the contract. The button is "Widerruf bestätigen", and the record on screen carries the date and the time
- **It is always there**, also with no contract and after the fourteen days. Whether a withdrawal is in time is checked by the operator: a customer of the older terms has longer, and a signed-out page must not tell whether an account has a contract
- **Every withdrawal reaches the operator**, also one that met no account or no contract: a mistyped address, a payment whose webhook is late, an account deleted since. Those from the open form come together in one email a day (`sendDigest`), so that made-up addresses can neither bury the real notices nor use up the sending quota that sign-in emails share. An ordinary cancellation of nothing is still forgotten
- **The holder gets an acknowledgement** of every withdrawal that names their account (§ 356a (4) BGB). From the open form it repeats the name only when it is the account's own, since DevStash does not carry a stranger's words (ADR 0032)

### Stored, also when signed in

A withdrawal and a cancellation for good cause of a signed-in user are stored as a `CancellationDeclaration` (`signedIn`, with the user's id) and worked on before the answer. Before, a notice to the operator that did not go out was lost for a running contract, and a failure of Stripe refused the declaration. Now the daily job goes on with it, like with a signed-out one. An ordinary cancellation signed in stays a direct call: it is done or it is refused, and nobody has to act on it.

### Abuse

- The open form counts a withdrawal by the address as typed from one IP address, beside the limit by IP address that it shares with the cancellation: a stranger must not use up the right of the holder on its last day
- What is limited by the day is the email to the holder (`WITHDRAWAL_RECEIPT`). A declaration past it is taken all the same, and the notice says that the holder was not written to
- The notice to the operator says whether the holder was signed in. A line break in a name or a reason cannot add a line that looks like a fact

### Runbook for the operator

1. Read `sentBy`. A declaration from the open form is confirmed with the holder first: write to the address on file. With no `userId` there is none: answer the address given, name no contract, and ask for the order's date and the address of the account
   - `acknowledged: no` means the holder still needs an acknowledgement (§ 356a (4) BGB): send it by hand
   - The same `declaration` can come twice, as a notice and as a hand-over: look whether it is refunded already
2. Look at the subscription in Stripe. Resumed since `declaredAt` means the holder did not mean it: ask
3. In time? Fourteen days from `orderedAt`; longer for terms of `2026-11-18`
4. Cancel the subscription immediately and refund the payment by `refundBy`, less the share for the days used at the price paid, or in full as goodwill
5. Late: answer that the contract ends with its term, which it already does

## Consequences

- Three new columns, empty or with a default, so the deployment before this one keeps working. A rollback has one trap: older code confirms a stored withdrawal as an ordinary cancellation and deletes it. Before a rollback, look for rows with `kind = 'withdrawal'`
- The refund is work by hand. With more than a few a month, it becomes a service of its own
- New on the lawyer's list: the reading above, the name left out of an acknowledgement, whether a footer link is "prominently placed" (§ 356a (1) BGB), and the missing end date on the cancellation page (§ 312k (2) no. 1 d BGB)

## Sources

Read on 2026-12-31: §§ [327](https://www.gesetze-im-internet.de/bgb/__327.html), [356](https://www.gesetze-im-internet.de/bgb/__356.html), [356a](https://www.gesetze-im-internet.de/bgb/__356a.html), [357](https://www.gesetze-im-internet.de/bgb/__357.html), [357a](https://www.gesetze-im-internet.de/bgb/__357a.html) BGB; [Anlage 1 to Art. 246a § 1 EGBGB](https://www.gesetze-im-internet.de/bgbeg/art_253anlage_1.html); CJEU, C-234/25, [press release 97/26](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260097en.pdf); the date of the duty: [IHK Osnabrück](https://www.ihk.de/osnabrueck/recht-und-fair-play/recht/internetrecht/widerrufsbutton-ab-juni-2026-6975440).
