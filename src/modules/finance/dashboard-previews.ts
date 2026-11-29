type Entry = { id: string; description: string; amountInCents: bigint };
export function previewFixedExpenses(data: { expenses: (Entry & { date: Date | null })[]; cardTransactions: (Entry & { occurredAt: Date })[] }) {
    const rows = [...data.expenses.map(row => ({ ...row, key: 'expense:'+row.id, card: false })), ...data.cardTransactions.map(row => ({ ...row, date: row.occurredAt, key: 'transaction:'+row.id, card: true }))];
    rows.sort((a,b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) || a.description.localeCompare(b.description,'pt-BR') || a.key.localeCompare(b.key));
    return { count: rows.length, rows: rows.slice(0,3) };
}
export function summarizeCardPurchases(transactions: { cardId: string; card: { name: string }; amountInCents: bigint }[]) {
    const groups = new Map<string, { id: string; name: string; count: number; total: bigint }>();
    let total = BigInt(0);
    for (const row of transactions) {
        const group = groups.get(row.cardId) ?? { id: row.cardId, name: row.card.name, count: 0, total: BigInt(0) };
        group.count++;
        group.total += row.amountInCents;
        total += row.amountInCents;
        groups.set(row.cardId, group);
    }
    const rows = [...groups.values()].sort((a,b) => a.total === b.total ? a.name.localeCompare(b.name,'pt-BR') || a.id.localeCompare(b.id) : a.total > b.total ? -1 : 1);
    return { total, count: transactions.length, cardCount: groups.size, rows: rows.slice(0,3) };
}
