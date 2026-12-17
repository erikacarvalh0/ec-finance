-- When each session started: deleting the account asks for a recent sign-in. Sessions
-- that already exist stay without a date, which counts as not recent.
ALTER TABLE "Session" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "Session" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;

-- The app only uses Google to sign in and never calls it afterwards, so the tokens
-- are no longer stored (see lib/auth/adapter). Erases the ones already there.
UPDATE "Account" SET "access_token" = NULL, "refresh_token" = NULL, "id_token" = NULL;
