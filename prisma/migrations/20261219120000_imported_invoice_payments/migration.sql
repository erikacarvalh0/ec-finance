-- A payment printed in an imported invoice for the one before it, when that one has no purchases yet.
CREATE TABLE "ImportedInvoicePayment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "importKey" TEXT NOT NULL,
    "amountInCents" BIGINT NOT NULL,
    "paidAt" DATE NOT NULL,
    "dismissedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportedInvoicePayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ImportedInvoicePayment_positive_amount_check" CHECK ("amountInCents" > 0),
    CONSTRAINT "ImportedInvoicePayment_period_check" CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);

CREATE UNIQUE INDEX "ImportedInvoicePayment_cardId_importKey_key" ON "ImportedInvoicePayment"("cardId", "importKey");
CREATE INDEX "ImportedInvoicePayment_userId_period_idx" ON "ImportedInvoicePayment"("userId", "period");

ALTER TABLE "ImportedInvoicePayment" ADD CONSTRAINT "ImportedInvoicePayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ImportedInvoicePayment" ADD CONSTRAINT "ImportedInvoicePayment_cardId_userId_fkey" FOREIGN KEY ("cardId", "userId") REFERENCES "CreditCard"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- The single expense that stands for a whole invoice (YYYY-MM) until its purchases are imported.
ALTER TABLE "Expense" ADD COLUMN "invoiceTotalFor" TEXT;
CREATE UNIQUE INDEX "Expense_cardId_invoiceTotalFor_key" ON "Expense"("cardId", "invoiceTotalFor");
