import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { importCardTransactions } from '@/modules/transactions/import';
import { previewCardTransactionImport } from '@/modules/transactions/import-preview';
import { bulkReclassifyExpenses } from './bulk-category';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Dedicated integration database required');
}
const prisma = new PrismaClient();
const users: string[] = [];
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
});

type Charge = [description: string, date: string, cents: number, fixed?: boolean];

async function seed(charges: Charge[]) {
    const { id: userId } = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
    users.push(userId);
    const connection = await prisma.bankConnection.create({
        data: { userId, provider: 'test', externalItemId: userId },
    });
    const card = (name: string) =>
        prisma.creditCard.create({
            data: { userId, connectionId: connection.id, externalAccountId: name + userId, name },
        });
    const [{ id: cardId }, { id: otherCardId }] = [await card('a'), await card('b')];
    const category = (name: string) => prisma.category.create({ data: { userId, name, type: 'EXPENSE' } });
    const [old, leisure] = [await category('Antiga'), await category('Lazer E2E')];
    const add = ([description, date, cents, fixed]: Charge, card = cardId) =>
        prisma.expense.create({
            data: {
                userId,
                cardId: card,
                source: 'IMPORTED',
                externalId: randomUUID(),
                description,
                amountInCents: BigInt(cents),
                paymentMethod: 'CREDIT',
                type: fixed ? 'FIXED' : 'VARIABLE',
                categoryId: old.id,
                date: new Date(date),
                createdAt: new Date(date),
            },
        });
    const ids: string[] = [];
    for (const charge of charges) ids.push((await add(charge)).id);
    /** Which of the charges are in the new category, by position. */
    const changed = async () => {
        const saved = await prisma.expense.findMany({
            where: { userId, categoryId: leisure.id },
            select: { id: true },
        });
        return ids.flatMap((id, index) => (saved.some((item) => item.id === id) ? [index] : []));
    };
    const pick = (...at: number[]) =>
        bulkReclassifyExpenses(prisma, userId, {
            items: at.map((index) => ({ id: ids[index] })),
            categoryId: leisure.id,
        });
    return { userId, cardId, otherCardId, ids, add, changed, pick, leisure, old };
}

const sunglass: Charge[] = [
    ['Sunglass - Parcela 5/10', '2026-08-12', 9990],
    ['Sunglass - Parcela 6/10', '2026-09-12', 9990],
    ['Sunglass - Parcela 7/10', '2026-10-12', 9990],
    // The cents left by the division, and a date a month off its invoice.
    ['Sunglass - Parcela 8/10', '2026-10-31', 9994],
];

describe('the category of an imported purchase', () => {
    it('changes in that installment and the next ones, never the ones before', async () => {
        const { pick, changed } = await seed(sunglass);
        await pick(1);
        expect(await changed()).toEqual([1, 2, 3]);
    });

    it('changes only the last installment when there is none after it', async () => {
        const { pick, changed } = await seed(sunglass);
        await pick(3);
        expect(await changed()).toEqual([3]);
    });

    it('leaves other purchases alone', async () => {
        const { pick, changed, add, otherCardId, leisure } = await seed([
            sunglass[1],
            ['Sunglass - Parcela 7/10', '2026-10-12', 5000],
            ['Sunglass - Parcela 7/12', '2026-10-12', 9990],
            ['Outra loja - Parcela 7/10', '2026-10-12', 9990],
            // Bought months later.
            ['Sunglass - Parcela 7/10', '2027-03-12', 9990],
            ['Sunglass', '2026-10-12', 9990],
        ]);
        const elsewhere = await add(sunglass[2], otherCardId);
        await pick(0);
        expect(await changed()).toEqual([0]);
        expect((await prisma.expense.findUniqueOrThrow({ where: { id: elsewhere.id } })).categoryId).not.toBe(
            leisure.id,
        );
    });

    it('tells the same purchase made in two months in a row apart', async () => {
        const { pick, changed } = await seed([
            sunglass[1],
            sunglass[2],
            ['Sunglass - Parcela 7/10', '2026-11-12', 9990],
        ]);
        await pick(0);
        expect(await changed()).toEqual([0, 1]);
    });

    it('changes the next months of a subscription, and only that purchase of a one-off', async () => {
        const { pick, changed } = await seed([
            ['Netflix', '2026-08-05', 3990, true],
            ['Netflix', '2026-09-05', 3990, true],
            ['Netflix', '2026-10-05', 4490, true],
            ['Mercado', '2026-09-05', 3000],
            ['Mercado', '2026-10-05', 3000],
        ]);
        await pick(1, 3);
        expect(await changed()).toEqual([1, 2, 3]);
    });

    it('tells two subscriptions of the same store apart', async () => {
        const { pick, changed } = await seed([
            ['Apple', '2026-09-05', 1000, true],
            ['Apple', '2026-09-20', 3000, true],
            ['Apple', '2026-10-20', 3000, true],
        ]);
        await pick(0);
        expect(await changed()).toEqual([0]);
    });

    it('reaches the next ones when it already had the category', async () => {
        const { pick, changed, ids, leisure } = await seed(sunglass);
        await prisma.expense.update({ where: { id: ids[1] }, data: { categoryId: leisure.id } });
        await pick(1);
        expect(await changed()).toEqual([1, 2, 3]);
    });

    it('changes the next ones from the edit form, and only their category', async () => {
        const { userId, ids, changed, leisure } = await seed(sunglass);
        const edit = (categoryId: string) =>
            updateOwnedExpense(prisma, userId, ids[1], {
                description: 'Óculos',
                amountInCents: '10000',
                type: 'VARIABLE',
                paymentMethod: 'CREDIT',
                installments: 1,
                categoryId,
                date: '2026-09-12',
            });
        await edit(leisure.id);
        expect(await changed()).toEqual([1, 2, 3]);
        expect(await prisma.expense.findUniqueOrThrow({ where: { id: ids[2] } })).toMatchObject({
            description: 'Sunglass - Parcela 7/10',
            amountInCents: BigInt(9990),
        });
    });

    it('comes from the previous installment in the next import, before the store', async () => {
        const { userId, cardId, pick, leisure, old } = await seed([
            ...sunglass,
            // Newer, in the old category.
            ['Sunglass', '2026-11-20', 2000],
        ]);
        await pick(1);
        const input = [
            ['Sunglass - Parcela 9/10', '9990'],
            ['Sunglass - Parcela 1/2', '4500'],
        ].map(([description, amountInCents]) => ({
            providerTransactionId: randomUUID(),
            description,
            amountInCents,
            occurredAt: '2026-12-12T12:00:00.000Z',
        }));
        const { toImport } = await previewCardTransactionImport(prisma, userId, cardId, input);
        expect(toImport.map((item) => item.suggestedCategory?.id)).toEqual([leisure.id, old.id]);
        await importCardTransactions(prisma, userId, cardId, input);
        const saved = await prisma.expense.findMany({
            where: { userId, date: new Date('2026-12-12T12:00:00.000Z') },
            orderBy: { amountInCents: 'desc' },
        });
        expect(saved.map((item) => item.categoryId)).toEqual([leisure.id, old.id]);
    });
});
