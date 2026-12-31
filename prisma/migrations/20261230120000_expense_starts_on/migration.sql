-- Additive: when null, an expense counts from its own date, as before.
ALTER TABLE "Expense" ADD COLUMN "startsOn" DATE;
