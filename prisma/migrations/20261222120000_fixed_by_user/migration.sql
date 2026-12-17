-- Whether the user chose if an imported purchase is fixed: imports mark the ones that
-- repeat every month by themselves, except those the user unmarked.
ALTER TABLE "Expense" ADD COLUMN "fixedByUser" BOOLEAN NOT NULL DEFAULT false;
