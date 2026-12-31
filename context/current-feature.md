# Current Feature: A broken production tells someone

## Status

In Progress

## Goals

- `GET /api/health`: commit, database, last complete daily run
- The daily run leaves its time in Upstash
- The post-deploy smoke checks the database, the commit and (scheduled) the daily run
- A red run opens an issue assigned to the owner; a daily run and a run by hand
- `InvalidProvider` is a refused request, no event
- An action the server no longer knows says "reload" (`newVersion`)
- ADR 0044 and the docs that promised more

## Notes

Spec: `context/features/50.production-tells-someone.md`

## Model

- Plan: opus (a new route and a changed rule 6)
- Implementation: opus
- architecture-reviewer: opus

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
