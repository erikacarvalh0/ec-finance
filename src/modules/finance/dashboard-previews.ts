import type { PrismaClient } from '@prisma/client';

type Entry = { id: string; description: string; amountInCents: bigint };
export function previewFixedExpenses(data: {
    expenses: (Entry & { date: Date | null })[];
    cardTransactions: (Entry & { occurredAt: Date })[];
}) {
    const rows = [
        ...data.expenses.map((row) => ({
            ...row,
            key: 'expense:' + row.id,
            card: false,
        })),
        ...data.cardTransactions.map((row) => ({
            ...row,
            date: row.occurredAt,
            key: 'transaction:' + row.id,
            card: true,
        })),
    ];
    rows.sort(
        (a, b) =>
            (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity) ||
            a.description.localeCompare(b.description, 'pt-BR') ||
            a.key.localeCompare(b.key),
    );
    return { count: rows.length, rows: rows.slice(0, 3) };
}
export function summarizeCardPurchases(
    transactions: { cardId: string; card: { name: string }; amountInCents: bigint }[],
) {
    const groups = new Map<string, { id: string; name: string; count: number; total: bigint }>();
    let total = BigInt(0);
    for (const row of transactions) {
        const group = groups.get(row.cardId) ?? { id: row.cardId, name: row.card.name, count: 0, total: BigInt(0) };
        group.count++;
        group.total += row.amountInCents;
        total += row.amountInCents;
        groups.set(row.cardId, group);
    }
    const rows = [...groups.values()].sort((a, b) =>
        a.total === b.total
            ? a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id)
            : a.total > b.total
              ? -1
              : 1,
    );
    return { total, count: transactions.length, cardCount: groups.size, rows: rows.slice(0, 3) };
}

export async function getDashboardCardPurchases(
    database: Pick<PrismaClient, 'expense' | 'transaction'>,
    userId: string,
    month: Date,
) {
    const start = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
    const end = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));

    const [transactions, expenses] = await Promise.all([
        database.transaction.findMany({
            where: { userId, occurredAt: { gte: start, lt: end } },
            select: { cardId: true, card: { select: { name: true } }, amountInCents: true },
        }),
        database.expense.findMany({
            where: {
                userId,
                paymentMethod: 'CREDIT',
                cardId: { not: null },
                linkedTransactionId: null,
                OR: [{ date: { gte: start, lt: end } }, { date: null, createdAt: { gte: start, lt: end } }],
            },
            select: { cardId: true, card: { select: { name: true } }, amountInCents: true },
        }),
    ]);

    return summarizeCardPurchases([
        ...transactions,
        ...expenses.flatMap((expense) =>
            expense.cardId && expense.card
                ? [
                      {
                          cardId: expense.cardId,
                          card: expense.card,
                          amountInCents: expense.amountInCents,
                      },
                  ]
                : [],
        ),
    ]);
}
