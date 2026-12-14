import type { LedgerExpense, LedgerIncome, LedgerMonth } from '@/modules/ledger/build';

export type IndicatorCategory = { id: string; name: string; color: string; type: 'EXPENSE' | 'INCOME' };
type Entry = { amountInCents: bigint; category: IndicatorCategory | null };

export function summarizeIndicators(entries: Entry[], type: IndicatorCategory['type']) {
    const groups = new Map<string, { id: string; name: string; color: string; cents: bigint }>();
    let total = BigInt(0);
    for (const entry of entries) {
        if (entry.amountInCents < BigInt(0)) return null;
        total += entry.amountInCents;
        const category = entry.category;
        if (!category || category.type !== type || entry.amountInCents === BigInt(0)) continue;
        const previous = groups.get(category.id);
        groups.set(category.id, {
            id: category.id,
            name: category.name,
            color: category.color,
            cents: (previous?.cents ?? BigInt(0)) + entry.amountInCents,
        });
    }
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    return {
        total: Number(total),
        categories: [...groups.values()]
            .map((row) => ({ ...row, cents: Number(row.cents) }))
            .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id)),
    };
}

/** The month's incomes and expenses by category, from the month ledger (cancelled occurrences left out). */
export function summarizeLedgerIndicators(
    month: Pick<LedgerMonth, 'incomes' | 'expenses'>,
    categories: readonly IndicatorCategory[],
) {
    const byId = new Map(categories.map((category) => [category.id, category]));
    const entries = (items: readonly (LedgerExpense | LedgerIncome)[]) =>
        items
            .filter((item) => item.status !== 'CANCELED')
            .map((item) => ({
                amountInCents: item.effectiveAmountInCents,
                category: (item.categoryId && byId.get(item.categoryId)) || null,
            }));
    return {
        income: summarizeIndicators(entries(month.incomes), 'INCOME'),
        expense: summarizeIndicators(entries(month.expenses), 'EXPENSE'),
    };
}
