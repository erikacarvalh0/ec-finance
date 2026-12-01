# Manual Prisma migrations for Neon production

`.github/workflows/production-migrations.yml` applies the reviewed Prisma migrations to the production database from GitHub Actions, so nobody runs migration commands against production from a laptop. Like the staging workflow, it is **manual only**: nothing runs on push, merge or deploy.

## One-time GitHub setup

1. In GitHub `ec-finance`, go to **Settings → Environments → New environment** and create `production`. Add **Required reviewers** (yourself) so every run waits for an explicit approval.
2. In the **production** environment, add:
   - **Secret** `PRODUCTION_DATABASE_URL`: the connection string of the Neon **production** branch (Neon → Connect). Prefer the direct (non-pooler) endpoint for migrations.
   - **Variable** `PRODUCTION_DATABASE_HOST`: only the hostname from that connection string (e.g. `ep-example.sa-east-1.aws.neon.tech`). It has to match exactly.
   - **Secret** `NEON_API_KEY`: a Neon API key (Neon → Account settings → API keys). The workflow uses it to create the backup branch.
   - **Variable** `NEON_PROJECT_ID`: the Neon project ID (Project settings).
   - **Variable** `NEON_PRODUCTION_BRANCH_ID` (recommended): the ID of the production branch (`br-…`). If it is missing, the backup is taken from the project's default branch.
3. Do not add any of these as repository-wide secrets. They belong to the `production` environment only.

## Run

1. **Actions → Production database migrations (manual) → Run workflow**, with **Branch: main**. Other dispatch refs are rejected.
2. Run `status` first. It lists the pending migrations. A nonzero exit while migrations are pending is expected.
3. To apply, choose `apply`, keep **source** `staging` when releasing staging to production, and enter `APPLY-PRODUCTION-MIGRATIONS`.
4. Approve the run when the environment asks. The job then:
   1. checks the database hostname;
   2. shows the status;
   3. **creates a Neon backup branch** named `backup-before-migrations-<date>-run-<id>` (the run stops before any migration if this fails);
   4. runs `prisma migrate deploy`;
   5. checks the status again.

Apply the migrations **before** merging the release PR. They are additive, so the code currently in production keeps working on the migrated schema.

## Rollback

If a migration fails or the data looks wrong, do not rerun blindly. The backup branch holds the data as it was right before the run: restore production from it in the Neon console (**Branches → Restore**), or point a new database at it to compare. Delete old backup branches once the release is validated. See also `docs/beta-migrations.md`.
