# 0044. Who learns that production is broken, and what an old tab says

- Status: accepted
- Date: 2026-12-31
- Amends: [ADR 0016](0016-error-monitoring-with-sentry.md) (the filter of the alert, how often a failure is reported, the tags and the path of an event), [ADR 0043](0043-withdrawal-until-settled.md) (who watches the daily run), rule 6 of the architecture rules

## Context

Every merge deploys production, and a check of the live site ran after each deploy. On a production build with no database it was green: every page it asked for is static or stops at the session, and an app page streams its shell with a 200 before the first query fails. It could also meet the deployment before. And a red run would have told nobody: GitHub mails the user who triggered a run, which here is `vercel[bot]`.

The daily cron finishes declarations with a legal deadline. A job that throws reaches Sentry; a run that never starts leaves no line and no event, and ADR 0043 said that it is watched.

And what did reach Sentry was not what ADR 0016 says. "One failure is reported once a minute per instance" held for a caught error only: twenty loads of the dashboard without a database made 46 events, 44 of them from `onRequestError`. The other way round, the SDK's `Dedupe` drops an event that equals the one before, however long ago that was.

The same silence stood behind the updates. GitHub cancelled Dependabot's weekly npm run after 55 minutes every week from 2026-11-24 on, and no PR looked like nothing to do: 38 packages were behind, and the security release of Next.js came by hand. One package hung it: `npm install vitest@<new> --force`, alone, never ends beside a package that peers it exactly.

A tab that stays open over a deploy calls Server Actions of the build before. Next.js makes their ids from a key that it keeps in the build cache for 14 days. While the key lives, the call works and the page then loads anew. With another key, or after an action was moved or renamed, the server answers 409, and the app said "Couldn't create the item" to every try.

## Options

1. **An uptime service** (or Sentry's uptime and cron monitors). A check a minute from outside. One more setting that lives with a vendor and not in the repository, a query a minute that keeps Neon from suspending on the free plan, and for the cron one more kind of data that leaves (ADR 0016).
2. **A route that says how the site is, asked by the workflow that exists,** after each deploy and once a day.
3. For the old tab: **Vercel's Skew Protection** (Pro plan), **a fixed `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`** (keeps the ids over the 14 days, not over a rename, and is one more secret to renew), or **words that say what helps**.

## Decision

Option 2, and the words.

- **`GET /api/health`** answers the commit (`VERCEL_GIT_COMMIT_SHA`), whether the database answers a `SELECT 1` within five seconds, whether the rate limiter does (Upstash and its keys: it fails closed, so without it nobody signs in with a password, and search, uploads and AI refuse), and when the daily run last ended. 200, or 503 without one of the two. It is public and holds nothing of a user; the commit is public in GitHub. An instance asks the database at most once in ten seconds and Upstash at most once a minute, since the commands of Upstash are counted and sign-in needs them. One address gets 30 answers a minute from its memory, never from Upstash. It has no gate against foreign pages (ADR 0041), so a person can open it. It calls `lib` alone, with no feature behind it: the third exception of rule 6
- **The daily run leaves its time** in Upstash once no job threw, under a key that names the environment, since Preview shares the database. It proves that the run came to its end, not that every row went well: a declaration that failed inside a job is reported to Sentry by that job
- **`post-deploy.yml`** asks for the commit of the deployment, the database, the rate limiter, the pages, and one script that the sign-in page names; every day at 05:17 UTC (`daily-check.yml` calls it) also for a daily run since 03:00 of that day. Not "younger than a day": a run by hand the morning before would then hide a night that never came
- **A red run opens an issue** assigned to the owner, or comments on the open one, and names the owner. The issue is public, as the repository and its logs are: it holds a link to the run and no detail. By hand the workflow takes another origin, which is how the alarm is tested
- **The error code `newVersion`**: "DevStash was updated while this page was open. Copy any text you haven't saved, then reload the page." `thrownCode` (`lib/errors/thrown-code.ts`) gives it for the error Next.js throws, and `toastThrown` shows it until it is closed (a dialog stays open under a click on a toast, or the text would be gone with it); a guard test fails for a browser file that imports an action, has a catch and never asks
- **`updates-check.yml`** looks every Wednesday whether the weekly run finished, and tells the owner in the same way. Vitest is out of Dependabot's hands and moves by hand, its packages together
- **One throttle for every report** (`lib/observability/report-throttle.ts`): the same failure, caught or not, goes to Sentry once a minute per instance, and once a minute per tab of a browser; `Dedupe` is off on the server. The same means the sentence, the class, the codes and the first frames of our own code, so two bugs of one page rarely hide each other; a promise that rejects with nobody listening counts too. The reference on a later error page may then have no event, so the digest is in the line of the log too
- **The name of a custom type no longer leaves.** The address of its page is made of that name (`/items/therapie-notizen`), and the path went to Sentry with every event of the page, against ADR 0016 and the privacy notice. It is `/items/[type]` now in the request and the transaction. A frame of the stack names its file and function only when the file is code of the build, of a package or of Node: an inline script has the address of its page, and a line of the error's message can look like a frame. Of the tags only the ids and three named ones pass; before, every tag did
- **The Sentry SDK no longer prints an error as text** (Auth.js in the proxy, an instance of its own without our logger, still does). The SDK's handler of rejected promises printed the stack with its message, as a string, past `installSafeConsoleError`; it reports now and prints nothing. A probe of the end-to-end build holds it
- **A silent database costs the health check one connection a minute,** not one per question, and the pool waits ten seconds for a connection, so a page fails with an error instead of hanging
- **`errorCode` and `errorStatus` are tags** of an event: every Prisma error has one class name, and the stand-in has no message
- **A stranger's request to Auth.js is no event.** `GET /api/auth/callback/credentials` was one, with a mail: its `InvalidProvider` is a refused request now. A provider we do not have (`/callback/google`) made Auth.js throw a plain error; the route answers it 404 before Auth.js sees it (`auth/domain/auth-route.ts`). A POST with broken JSON still is an event

## What stays unseen

- **Up to a day** of a site that is down without a deploy and without an error of ours (the domain, Vercel itself). A database that fails under real visitors reaches Sentry at once
- **The schedule itself.** GitHub may start it late, and in a public repository it disables a scheduled workflow after 60 days without activity. The schedule has a file of its own, so the check after a deploy stays on
- **What needs a session.** Nobody signs in on the live site: that would need an account and its password in GitHub
- **A rollback** to a deployment before this one has no `/api/health`: the daily check is red until the site moves on
- **Security alerts of dependencies are off** in the repository's settings (Dependabot alerts and security updates, read on 2026-12-31). A setting of the owner's, like the next one
- **The alert in Sentry has no filter on `production`** (read on 2026-12-31). ADR 0016 said it has one. An error of a developer's machine with a DSN in its `.env` can send a mail too; the filter is a setting in Sentry and the owner's to make
