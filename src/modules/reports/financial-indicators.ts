import type { PrismaClient } from '@prisma/client';
import { incomeOccursIn, incomesInRangeWhere } from '@/modules/income/recurrence';

type Category = { id: string; name: string; color: string; type: 'EXPENSE' | 'INCOME' };
type Entry = { amountInCents: bigint; category: Category | null };

export function summarizeIndicators(entries: Entry[], type: Category['type']) {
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

export async function getFinancialIndicators(database: PrismaClient, userId: string, month: Date) {
    if (!userId.trim()) throw new Error('Authenticated user required');
    const from = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
    const to = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const dates = [{ date: { gte: from, lt: to } }, { date: null, createdAt: { gte: from, lt: to } }];
    const select = {
        amountInCents: true,
        category: { select: { id: true, name: true, color: true, type: true } },
    } as const;
    const [incomes, expenses, transactions] = await database.$transaction(
        [
            database.income.findMany({
                where: { userId, ...incomesInRangeWhere(from, to) },
                select: { ...select, type: true, date: true, createdAt: true, endsOn: true },
            }),
            database.expense.findMany({ where: { userId, OR: dates, linkedTransactionId: null }, select }),
            database.transaction.findMany({ where: { userId, occurredAt: { gte: from, lt: to } }, select }),
        ],
        { isolationLevel: 'RepeatableRead' },
    );
    return {
        // A salary or recurring income counts in every month it repeats.
        income: summarizeIndicators(
            incomes.filter((income) => incomeOccursIn(income, from)),
            'INCOME',
        ),
        expense: summarizeIndicators([...expenses, ...transactions], 'EXPENSE'),
    };
}
