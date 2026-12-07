# Branching and releases

Two long-lived branches, each tied to an environment:

| Branch | Environment | Domain | Database |
|---|---|---|---|
| `staging` | Vercel preview (behind Vercel Authentication) | `stg-finance.erikacarvalho.dev` | Neon `staging` branch |
| `main` | Vercel production | `finance.erikacarvalho.dev` | Neon `production` branch |

Both branches are protected from deletion by the GitHub ruleset **Protect long-lived branches** (Settings → Rules → Rulesets). The "Delete branch" button after merging a release PR is refused for `staging`. Deleting it twice on 2026-12-07 retargeted open PRs to `main`. Don't disable the ruleset to clean up branches.

## Path of a change

1. Branch from `origin/staging` with a `feat/`, `fix/`, `refactor/`, `test/`, `chore/`, `perf/`, `build/`, `ci/` or `docs/` prefix.
2. Open the PR with base **`staging`**. CI (`build`, `postgres-integration`, `browser-smoke`) must be green.
3. After merge, Vercel deploys `stg-finance`. The staging build applies pending migrations to the staging database (`scripts/staging-migration-gate.mjs`). Validate there.
4. Release: open a PR with head **`staging`** and base **`main`**. Production runs `main`.

Do not open feature PRs against `main`. Feature PRs that went straight to `main` (#256–#262) caused a 600-commit divergence that took a dedicated reconciliation PR (#265) to undo.

The exception is a GitHub Actions workflow that has to be dispatchable: `workflow_dispatch` only shows **Run workflow** for files on the default branch (`main`). Merge such a PR into `main`, then sync `main` back into `staging` (PR with head `main` and base `staging`).

## Releasing to production

Before merging the staging → main PR:

1. Compare `prisma/migrations` between the branches (`git diff --stat origin/main origin/staging -- prisma/migrations`).
2. If there are new migrations, run **Actions → Production database migrations (manual)**: first `status`, then `apply` (it backs up the database to a Neon branch first). See [production migrations](production-migrations-workflow.md). Migrations must be additive, so that the code still running in production keeps working before the deploy.
3. Merge the release PR. Vercel deploys `main`.
4. Validate production (`/api/health`, sign-in, the main flows).

Who and when: the repository owner reviews and merges every PR, and decides when staging is validated enough to release. There is no fixed cadence.

## Keeping branches aligned

After a release, `main` equals `staging` plus the release merge commit. When `main` gets a commit that `staging` lacks (such as the workflow exception above), sync it with a `main` → `staging` PR right away.
