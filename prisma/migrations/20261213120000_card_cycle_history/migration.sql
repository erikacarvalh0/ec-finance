-- A card's earlier billing cycles: invoices up to "untilPeriod" (YYYY-MM) keep the closing and due days they had.
CREATE TABLE "CreditCardCycle" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "untilPeriod" TEXT NOT NULL,
    "closingDay" INTEGER NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditCardCycle_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CreditCardCycle_untilPeriod_check" CHECK ("untilPeriod" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    CONSTRAINT "CreditCardCycle_days_check" CHECK ("closingDay" BETWEEN 1 AND 31 AND "dueDay" BETWEEN 1 AND 31)
);

CREATE UNIQUE INDEX "CreditCardCycle_cardId_untilPeriod_key" ON "CreditCardCycle"("cardId", "untilPeriod");
CREATE INDEX "CreditCardCycle_userId_cardId_idx" ON "CreditCardCycle"("userId", "cardId");

ALTER TABLE "CreditCardCycle" ADD CONSTRAINT "CreditCardCycle_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CreditCardCycle" ADD CONSTRAINT "CreditCardCycle_cardId_userId_fkey" FOREIGN KEY ("cardId", "userId") REFERENCES "CreditCard"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
