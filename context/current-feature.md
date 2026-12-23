# Current Feature: Next.js 16.5 with the December security release

## Status

In Progress

## Goals

- `next` and `eslint-config-next` at exactly `16.5.3` together (the patched 16.5 line of the 2026-12-15 security release), lock file regenerated, nothing else bumped
- Peer ranges of `next-auth`, `next-intl` and `@sentry/nextjs` checked; no peer warning left
- Every check green: format, lint, typecheck, unit, `dom` and story tests, integration, `build`, e2e with the visual baselines, `test:instant`; then the `post-deploy.yml` smoke
- The advisory rows marked "checked below" in the spec verified: redirect chains of `sign-in` and `checkout`, a every action redirect and every local route that redirects off-site (`/api/auth/*` through `callbackUrl`), a HEAD to `/api/export` signed in as Pro (export counter), no `<Link>` or `router.*` with a user value
- Route table, headers of `/`, `/sign-in`, `/dashboard`, the `partialPrefetching: false` warning and the vendored React version re-checked; any change written in `docs/performance.md`, one line each
- Mentions of `16.4` in README, `docs/`, comments and `context/` updated where they describe the present; historical records left as written
- After the merge: the production deployment's `next` version checked through Vercel; `@dependabot recreate` on the open bot PRs

## Notes

- Spec: `context/features/28.next-16-5-security-upgrade.md` (advisory table and sources there)
- The fix is in 16.5.2; 16.5.3 (2026-12-17) adds bug-fix backports only and is `latest`. No patched 16.4.x exists
- One PR instead of the former Phase A / Phase B: the release is out, production has been exposed since 12-15
- DevStash is not exposed to the `distDir` and the two Image Optimization advisories (default `.next`, no `next/image`); exposed in principle to the Server Action redirect chain and to the build-time font CA issue (`next/font/google` in `src/app/fonts.ts`)
- The App Router runs Next's vendored React, so the bump can change React's runtime with `react` still at 19.3.1
- Non-goals: 16.5 features, React upgrades, Partial Prefetching on, Storybook 11 (PR #67, after this feature)
- Rollback: Vercel Instant Rollback first, then a revert of the bump PR (no migration)

## Model

- Plan: opus (row "a new dependency": a minor of the framework that changes the vendored React runtime)
- Implementation: sonnet (row "a new dependency")
- architecture-reviewer: opus (every row)

## History

Completed features are logged, oldest first, in context/feature-history.md. Read it only when you need past decisions.
