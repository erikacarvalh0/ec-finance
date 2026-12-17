-- Requests each user made in the current minute, for the API limit (see lib/rate-limit).
-- One row per user and limit, reused every minute, so the table does not grow with use.

-- CreateTable
CREATE TABLE "RequestCount" (
    "userId" TEXT NOT NULL,
    "bucket" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "RequestCount_pkey" PRIMARY KEY ("userId","bucket")
);

-- AddForeignKey
ALTER TABLE "RequestCount" ADD CONSTRAINT "RequestCount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
