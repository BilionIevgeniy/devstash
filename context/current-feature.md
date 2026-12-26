# Current Feature: Refuse the NUL character in user text

## Status

In Progress

## Goals

- Registration answers the same for a new and an existing address, whatever text the name holds: today a name with U+0000 answers 201 for an existing address and 500 for a new one, so a signed-out caller learns who has an account
- Every schema field whose text reaches Postgres refuses U+0000 with one error code, in English and German, before anything is read or written
- A list cursor or a `typeId` with U+0000 answers 400; a `tag` in the URL with it falls back to no filter, like any other bad value
- An imported item, collection or type with U+0000 fails alone; the rest of its batch goes on (ADR 0020)
- A new schema field cannot forget the rule: the lint asks for it

## Notes

- Inline spec, found while measuring the routes on `8e4bf6f` with a local production build and Postgres. Reproduced: the 201/500 pair of `POST /api/auth/register`, 500 for a cursor and a `typeId` with U+0000, the error page for `/items/notes?tag=%00`
- Postgres text cannot hold U+0000 (Prisma error P2039). Refused, not removed: dropping a character would change what the user wrote without a word
- Passwords and tokens are hashed before they reach the database, and the search text is split into words, so they do not need the rule
- No migration

## Model

- Plan: `opus` (auth and a change to a lint rule)
- Implementation: `opus` (the same row)
- architecture-reviewer: `opus`

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
