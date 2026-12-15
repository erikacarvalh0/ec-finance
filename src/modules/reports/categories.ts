interface CategorySpending {
    categoryId: string;
    name: string;
    spentInCents: bigint;
}

export function summarizeCategorySpending(rows: CategorySpending[]) {
    const categories = rows
        .filter((row) => row.spentInCents > BigInt(0))
        .sort((a, b) =>
            a.spentInCents === b.spentInCents ? a.name.localeCompare(b.name) : a.spentInCents > b.spentInCents ? -1 : 1,
        );
    const totalInCents = categories.reduce((sum, row) => sum + row.spentInCents, BigInt(0));
    return {
        totalInCents,
        categories: categories.map((row) => ({
            ...row,
            percentage: Number((row.spentInCents * BigInt(100) + totalInCents / BigInt(2)) / totalInCents),
        })),
    };
}

/**
 * Spending per category over the ledger months given, and the months' total
 * expenses. Both come from the same entries, so the categorized total is never
 * above the expenses; the difference is what has no category.
 */
export function sumCategorySpending(
    months: Array<{
        expenseTotalInCents: bigint;
        expenses: Array<{ categoryId: string | null; effectiveAmountInCents: bigint }>;
    }>,
    categories: Array<{ id: string; name: string }>,
) {
    const spent = new Map<string, bigint>();
    let expenseInCents = BigInt(0);
    for (const month of months) {
        expenseInCents += month.expenseTotalInCents;
        for (const expense of month.expenses) {
            if (!expense.categoryId) continue;
            spent.set(
                expense.categoryId,
                (spent.get(expense.categoryId) ?? BigInt(0)) + expense.effectiveAmountInCents,
            );
        }
    }
    return {
        expenseInCents,
        categories: categories.map((category) => ({
            categoryId: category.id,
            name: category.name,
            spentInCents: spent.get(category.id) ?? BigInt(0),
        })),
    };
}
