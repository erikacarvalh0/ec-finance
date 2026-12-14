-- Imported card purchases become expenses like any other: editable, categorizable,
-- archivable. "source" tells them apart and "externalId" keeps re-imports idempotent.
CREATE TYPE "ExpenseSource" AS ENUM ('MANUAL', 'IMPORTED');

ALTER TABLE "Expense"
    ADD COLUMN "source" "ExpenseSource" NOT NULL DEFAULT 'MANUAL',
    ADD COLUMN "externalId" TEXT;

-- A manual purchase linked to an imported one is the same real purchase, and every
-- total already counted the imported values: it takes them (amount, date, invoice id)
-- and keeps what the user wrote (description, and category when it had one).
UPDATE "Expense" AS e
SET "source" = 'IMPORTED',
    "externalId" = t."providerTransactionId",
    "amountInCents" = t."amountInCents",
    "date" = t."occurredAt"::date,
    "categoryId" = COALESCE(e."categoryId", t."categoryId"),
    "type" = CASE WHEN t."isFixed" THEN 'FIXED'::"ExpenseType" ELSE e."type" END
FROM "Transaction" AS t
WHERE e."linkedTransactionId" = t."id" AND e."userId" = t."userId";

-- Every other imported purchase becomes an expense of its own (same id).
INSERT INTO "Expense" (
    "id", "userId", "description", "amountInCents", "paymentMethod", "type", "date",
    "installments", "cardId", "categoryId", "createdAt", "source", "externalId"
)
SELECT t."id", t."userId", t."description", t."amountInCents", 'CREDIT',
       CASE WHEN t."isFixed" THEN 'FIXED'::"ExpenseType" ELSE 'VARIABLE'::"ExpenseType" END,
       t."occurredAt"::date, 1, t."cardId", t."categoryId", t."occurredAt", 'IMPORTED', t."providerTransactionId"
FROM "Transaction" AS t
WHERE NOT EXISTS (
    SELECT 1 FROM "Expense" AS e WHERE e."linkedTransactionId" = t."id" AND e."userId" = t."userId"
);

-- The link between the two is gone with the second table.
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_linkedTransactionId_userId_fkey";
DROP INDEX "Expense_linkedTransactionId_userId_key";
ALTER TABLE "Expense" DROP COLUMN "linkedTransactionId";

CREATE UNIQUE INDEX "Expense_cardId_externalId_key" ON "Expense"("cardId", "externalId");
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_imported_identity_check" CHECK (
    ("source" = 'IMPORTED') = ("externalId" IS NOT NULL)
    AND ("source" = 'MANUAL' OR "cardId" IS NOT NULL)
);

-- "Fixed" is now the expense's own type; the per-merchant rules were never applied on import.
DROP TABLE "FixedExpenseRule";
DROP TABLE "Transaction";
