import type { LedgerExpense } from '@/modules/ledger/build';

/** The month's fixed expenses (manual or imported, cancelled ones left out): total, count and the first three. */
export function previewFixedExpenses(expenses: readonly LedgerExpense[]) {
    const rows = expenses
        .filter((expense) => expense.fixed && expense.status !== 'CANCELED')
        .sort(
            (a, b) =>
                a.dueDate.getTime() - b.dueDate.getTime() ||
                a.description.localeCompare(b.description, 'pt-BR') ||
                a.key.localeCompare(b.key),
        );
    return {
        count: rows.length,
        totalInCents: rows.reduce((total, row) => total + row.effectiveAmountInCents, BigInt(0)),
        rows: rows.slice(0, 3).map((row) => ({
            key: row.key,
            description: row.description,
            amountInCents: row.effectiveAmountInCents,
        })),
    };
}

/** The month's card purchases (those whose invoice is due in it), grouped by card, largest first. */
export function summarizeCardPurchases(
    expenses: readonly LedgerExpense[],
    cards: readonly { id: string; name: string }[],
) {
    const names = new Map(cards.map((card) => [card.id, card.name]));
    const groups = new Map<string, { id: string; name: string; count: number; total: bigint }>();
    let total = BigInt(0);
    let count = 0;
    for (const expense of expenses) {
        if (!expense.invoice || expense.status === 'CANCELED') continue;
        const id = expense.invoice.cardId;
        const group = groups.get(id) ?? { id, name: names.get(id) ?? 'Cartão', count: 0, total: BigInt(0) };
        group.count++;
        group.total += expense.effectiveAmountInCents;
        total += expense.effectiveAmountInCents;
        count++;
        groups.set(id, group);
    }
    const rows = [...groups.values()].sort((a, b) =>
        a.total === b.total
            ? a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id)
            : a.total > b.total
              ? -1
              : 1,
    );
    return { total, count, cardCount: groups.size, rows: rows.slice(0, 3) };
}
