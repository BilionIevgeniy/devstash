# DevStash in one page (arc42-lite)

A short architecture description in the [arc42](https://arc42.org/) shape, with only the sections that help a newcomer: 1 goals, 3 context, 5 building blocks, 9 decisions. The others (constraints, runtime views, deployment, concepts, quality tree, risks, glossary) are in [architecture.md](architecture.md) (request flows, background work, deployment, known risks).

## 1. Introduction and goals

DevStash is a hub where a developer keeps snippets, prompts, commands, notes, files, images and links in one searchable place, grouped in collections. Free users get 50 items and 3 collections; Pro adds file uploads, custom types, AI features and export (see [project-overview.md](../context/project-overview.md)).

What the architecture has to deliver, in order:

1. **A user sees only their own data.** Every query and write carries the owner, and the integration tests prove it on a real database: one user with another's ids gets nothing, and the other's rows stay as they were
2. **A newcomer or an AI assistant knows where code goes.** One role per file, ranked features, checks in the lint
3. **A feature can be added without touching the others.** One-way dependencies, no cycles

## 3. Context and scope

```mermaid
flowchart LR
  dev([Developer<br/>in a browser])
  app[DevStash<br/>Next.js app]
  dev --> app
  app --> neon[(Neon Postgres<br/>data via Prisma)]
  app --> gh[GitHub<br/>OAuth sign-in]
  app --> resend[Resend<br/>email]
  app --> upstash[Upstash Redis<br/>rate limits]
  app --> stripe[Stripe<br/>billing]
  app --> r2[Cloudflare R2<br/>files]
  app --> openai[OpenAI<br/>AI features]
  app --> sentry[Sentry<br/>errors, EU region]
  stripe -->|webhook| app
  dev -->|uploads a file| r2
```

The app is hosted on Vercel, in Frankfurt like the database ([ADR 0038](adr/0038-frankfurt-region.md)).

| System        | Used for                                           | Reached through                                 | Status                                                        |
| ------------- | -------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------- |
| Neon Postgres | all data                                           | `lib/postgres/prisma.ts` (`@prisma/adapter-pg`) | in use                                                        |
| GitHub        | OAuth sign-in                                      | NextAuth in `auth/nextauth`                     | in use                                                        |
| Resend        | verification and reset emails                      | `lib/vendors/email.ts`                          | in use                                                        |
| Upstash Redis | rate limits                                        | `lib/vendors/rate-limit.ts`                     | in use                                                        |
| Stripe        | subscriptions and webhooks                         | `lib/vendors/stripe.ts`, owned by `billing`     | in use (test mode)                                            |
| Cloudflare R2 | files and images                                   | `lib/vendors/r2.ts`, owned by `files`           | in use                                                        |
| OpenAI        | tags, summaries, explanations, prompt optimization | `lib/vendors/openai.ts`, owned by `ai`          | in use                                                        |
| Sentry        | errors of the server and the browser               | `lib/observability/sentry.ts`                   | in use ([ADR 0016](adr/0016-error-monitoring-with-sentry.md)) |

A vendor SDK is imported only inside `lib/`; what the vendor means for the product stays in the feature ([ADR 0002](adr/0002-boundaries-enforced-by-eslint.md)).

## 5. Building block view

```text
app            routes and page composition only
features       by rank: auth · billing · item-types, files, editor · ai · items ·
               collections · search, import-export · account · app-shell
components/ui  shadcn primitives          lib   infrastructure and vendor clients
```

A feature imports only features of a lower rank. What each module owns, uses and exposes is in [modules.md](modules.md); the ranks and the placement rules are in [architecture-rules.md](../context/architecture-rules.md); the worked example and the request flows are in [architecture.md](architecture.md).

## 9. Architecture decisions

Every decision that shapes the structure has a record in [docs/adr/](adr/README.md); the index there lists them with their status, so this page does not repeat it.
