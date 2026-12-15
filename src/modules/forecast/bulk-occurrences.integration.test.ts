import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createManualCard } from '@/modules/cards/service';
import { bulkReclassifyIncomes } from '@/modules/income/bulk-category';
import { updateForecastOccurrences } from './occurrences';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Dedicated integration database required');
}
const prisma = new PrismaClient();
const day = (value: string) => new Date(value + 'T00:00:00Z');
let ownerId = '';
let otherId = '';

beforeAll(async () => {
    ownerId = (await prisma.user.create({ data: { email: `bulk-${randomUUID()}@example.test` } })).id;
    otherId = (await prisma.user.create({ data: { email: `bulk-other-${randomUUID()}@example.test` } })).id;
});
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
    await prisma.$disconnect();
});

const expense = (userId: string, description: string, extra: Record<string, unknown> = {}) =>
    prisma.expense.create({
        data: {
            userId,
            description,
            amountInCents: BigInt(1000),
            paymentMethod: 'PIX',
            type: 'VARIABLE',
            installments: 1,
            date: day('2026-12-05'),
            ...extra,
        },
    });

describe('marking several months at once', () => {
    it('marks every selected expense paid in its month', async () => {
        const [a, b] = [await expense(ownerId, 'Luz'), await expense(ownerId, 'Água')];
        const count = await updateForecastOccurrences(prisma, ownerId, 'expense', {
            status: 'SETTLED',
            items: [
                { sourceId: a.id, month: '2026-12' },
                { sourceId: b.id, month: '2026-12' },
            ],
        });
        expect(count).toBe(2);
        const occurrences = await prisma.expenseOccurrence.findMany({ where: { expenseId: { in: [a.id, b.id] } } });
        expect(occurrences.map((item) => item.status)).toEqual(['SETTLED', 'SETTLED']);
    });

    it('writes nothing when one item cannot be marked (a card purchase, another owner)', async () => {
        const card = await createManualCard(prisma, ownerId, { name: 'Cartão', closingDay: 26, dueDay: 3 });
        const own = await expense(ownerId, 'Gás');
        const onCard = await expense(ownerId, 'Mercado', { paymentMethod: 'CREDIT', cardId: card.id });
        const foreign = await expense(otherId, 'Alheia');
        for (const intruder of [onCard, foreign]) {
            await expect(
                updateForecastOccurrences(prisma, ownerId, 'expense', {
                    status: 'SETTLED',
                    items: [
                        { sourceId: own.id, month: '2026-12' },
                        { sourceId: intruder.id, month: '2026-12' },
                    ],
                }),
            ).rejects.toThrow();
        }
        expect(await prisma.expenseOccurrence.count({ where: { expenseId: own.id } })).toBe(0);
        expect(await prisma.expenseOccurrence.count({ where: { userId: otherId } })).toBe(0);
    });

    it('marks incomes received, and moves them to an income category of the owner only', async () => {
        const income = await prisma.income.create({
            data: {
                userId: ownerId,
                type: 'RECURRING',
                amountInCents: BigInt(500000),
                description: 'Salário',
                date: day('2026-10-05'),
            },
        });
        await updateForecastOccurrences(prisma, ownerId, 'income', {
            status: 'SETTLED',
            items: [
                { sourceId: income.id, month: '2026-11' },
                { sourceId: income.id, month: '2026-12' },
            ],
        });
        expect(await prisma.incomeOccurrence.count({ where: { incomeId: income.id, status: 'SETTLED' } })).toBe(2);

        const freelance = await prisma.category.findFirstOrThrow({
            where: { userId: ownerId, type: 'INCOME', name: 'Freelance' },
        });
        expect(await bulkReclassifyIncomes(prisma, ownerId, [income.id], freelance.id)).toBe(1);
        expect((await prisma.income.findUniqueOrThrow({ where: { id: income.id } })).categoryId).toBe(freelance.id);

        const foreignCategory = await prisma.category.findFirstOrThrow({ where: { userId: otherId, type: 'INCOME' } });
        await expect(bulkReclassifyIncomes(prisma, ownerId, [income.id], foreignCategory.id)).rejects.toThrow(
            'Category not found',
        );
        const expenseCategory = await prisma.category.findFirstOrThrow({ where: { userId: ownerId, type: 'EXPENSE' } });
        await expect(bulkReclassifyIncomes(prisma, ownerId, [income.id], expenseCategory.id)).rejects.toThrow(
            'Category not found',
        );
    });
});
