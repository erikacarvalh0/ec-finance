-- New accounts per network address and day (see lib/auth/signup-limit). The address
-- is stored only as a keyed hash, and rows of earlier days are deleted.

-- CreateTable
CREATE TABLE "SignupCount" (
    "addressHash" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "SignupCount_pkey" PRIMARY KEY ("addressHash","day")
);

-- CreateIndex
CREATE INDEX "SignupCount_day_idx" ON "SignupCount"("day");
