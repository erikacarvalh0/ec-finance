-- A salary becomes a recurring income in the "Salário" income category: the two
-- types already repeat the same way, and the category was set automatically.

-- A salary without a category (its "Salário" category was deleted) gets that category
-- back. A salary keeps its category otherwise, even if the user renamed it.
INSERT INTO "Category" ("id", "userId", "type", "name", "icon", "color", "iconBackground", "sortOrder")
SELECT DISTINCT 'salary_' || md5(i."userId"), i."userId", 'INCOME'::"CategoryType", 'Salário', 'wallet', '#16C6A2', '#D4F7EE', 0
FROM "Income" i
WHERE i."type" = 'SALARY' AND i."categoryId" IS NULL
ON CONFLICT DO NOTHING;

UPDATE "Income" i
SET "type" = 'RECURRING',
    "description" = COALESCE(i."description", 'Salário'),
    "categoryId" = COALESCE(
        i."categoryId",
        (SELECT c."id" FROM "Category" c WHERE c."userId" = i."userId" AND c."type" = 'INCOME' AND c."name" = 'Salário')
    )
WHERE i."type" = 'SALARY';

ALTER TYPE "IncomeType" RENAME TO "IncomeType_old";
CREATE TYPE "IncomeType" AS ENUM ('RECURRING', 'OTHER');
ALTER TABLE "Income" ALTER COLUMN "type" TYPE "IncomeType" USING ("type"::text::"IncomeType");
DROP TYPE "IncomeType_old";
