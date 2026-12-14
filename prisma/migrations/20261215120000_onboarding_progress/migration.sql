-- First-steps checklist shown to new users until every step is done.
ALTER TABLE "User" ADD COLUMN "onboardedAt" TIMESTAMP(3);

CREATE TABLE "OnboardingProgress" (
    "userId" TEXT NOT NULL,
    "categoriesSeenAt" TIMESTAMP(3),
    "cardsSeenAt" TIMESTAMP(3),
    "overviewSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingProgress_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "OnboardingProgress" ADD CONSTRAINT "OnboardingProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- People already using the app (with an income and an expense) skip the checklist.
UPDATE "User" AS u
SET "onboardedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Income" AS i WHERE i."userId" = u."id")
  AND EXISTS (SELECT 1 FROM "Expense" AS e WHERE e."userId" = u."id");
