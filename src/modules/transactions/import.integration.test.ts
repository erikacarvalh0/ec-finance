import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { setImportedExpenseFixed } from '@/modules/expenses/fixed';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { importCardTransactions } from './import';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Import integration requires dedicated ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
const input = [
    {
        providerTransactionId: 'purchase-1',
        description: 'Groceries',
        amountInCents: '2500',
        occurredAt: '2026-11-15T12:00:00.000Z',
    },
];

describe('PostgreSQL atomic transaction import', () => {
    let ownerId = '';
    let otherId = '';
    let cardId = '';
    let otherCardId = '';

    beforeAll(async () => {
        const owner = await prisma.user.create({
            data: { email: `import-owner-${runId}@example.test` },
        });
        const other = await prisma.user.create({
            data: { email: `import-other-${runId}@example.test` },
        });
        ownerId = owner.id;
        otherId = other.id;
        const ownerConnection = await prisma.bankConnection.create({
            data: { userId: ownerId, provider: 'test', externalItemId: `owner-${runId}` },
        });
        const otherConnection = await prisma.bankConnection.create({
            data: { userId: otherId, provider: 'test', externalItemId: `other-${runId}` },
        });
        const card = await prisma.creditCard.create({
            data: {
                userId: ownerId,
                connectionId: ownerConnection.id,
                externalAccountId: `owner-card-${runId}`,
                name: 'Owner card',
            },
        });
        const otherCard = await prisma.creditCard.create({
            data: {
                userId: otherId,
                connectionId: otherConnection.id,
                externalAccountId: `other-card-${runId}`,
                name: 'Other card',
            },
        });
        cardId = card.id;
        otherCardId = otherCard.id;
    });

    afterAll(async () => {
        if (ownerId && otherId) {
            await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
        }
        await prisma.$disconnect();
    });

    it('persists imported transactions and skips repeated imports', async () => {
        const first = await importCardTransactions(prisma, ownerId, cardId, input);
        expect(first).toEqual({ importedCount: 1, duplicateCount: 0 });
        const repeated = await importCardTransactions(prisma, ownerId, cardId, input);
        expect(repeated).toEqual({ importedCount: 0, duplicateCount: 1 });
        const saved = await prisma.expense.findMany({
            where: { userId: ownerId, cardId, externalId: 'purchase-1' },
        });
        expect(saved).toHaveLength(1);
        expect(saved[0]).toMatchObject({ amountInCents: BigInt(2500), source: 'IMPORTED', paymentMethod: 'CREDIT' });
    });

    it('never overwrites a purchase the user edited after importing it', async () => {
        await prisma.expense.updateMany({
            where: { userId: ownerId, cardId, externalId: 'purchase-1' },
            data: { description: 'Mercado do bairro', amountInCents: BigInt(2400) },
        });
        expect(await importCardTransactions(prisma, ownerId, cardId, input)).toEqual({
            importedCount: 0,
            duplicateCount: 1,
        });
        const saved = await prisma.expense.findFirstOrThrow({
            where: { userId: ownerId, cardId, externalId: 'purchase-1' },
        });
        expect(saved).toMatchObject({ description: 'Mercado do bairro', amountInCents: BigInt(2400) });
    });

    it('rolls back the entire batch on a conflict inside it', async () => {
        const conflicting = { ...input[0], providerTransactionId: 'in-batch' };
        await expect(
            importCardTransactions(prisma, ownerId, cardId, [
                { ...input[0], providerTransactionId: 'new-after-conflict' },
                conflicting,
                { ...conflicting, amountInCents: '9999' },
            ]),
        ).rejects.toThrow('Conflicting imported transactions');
        expect(
            await prisma.expense.count({
                where: { userId: ownerId, cardId, externalId: 'new-after-conflict' },
            }),
        ).toBe(0);
    });

    it('blocks another user card and keeps tenant records separate', async () => {
        await expect(importCardTransactions(prisma, otherId, cardId, input)).rejects.toThrow('Credit card not found');
        const result = await importCardTransactions(prisma, otherId, otherCardId, input);
        expect(result).toEqual({ importedCount: 1, duplicateCount: 0 });
        expect(
            await prisma.expense.count({
                where: { userId: otherId, cardId: otherCardId, externalId: 'purchase-1' },
            }),
        ).toBe(1);
    });

    it('rejects invalid amounts without database writes', async () => {
        await expect(
            importCardTransactions(prisma, ownerId, cardId, [
                {
                    ...input[0],
                    amountInCents: '0',
                },
            ]),
        ).rejects.toThrow();
        expect(await prisma.expense.count({ where: { userId: ownerId, cardId } })).toBe(1);
    });

    it('imports a purchase already marked as fixed, until the latest one is unmarked', async () => {
        const netflix = (month: string) => ({
            providerTransactionId: `netflix-${month}-${runId}`,
            description: 'Netflix.com',
            amountInCents: '4490',
            occurredAt: `2027-${month}-10T12:00:00.000Z`,
        });
        const typeOf = async (month: string) =>
            (
                await prisma.expense.findFirstOrThrow({
                    where: { userId: ownerId, cardId, externalId: netflix(month).providerTransactionId },
                })
            ).type;
        const mark = async (month: string, type: 'FIXED' | 'VARIABLE') => {
            const { id } = await prisma.expense.findFirstOrThrow({
                where: { userId: ownerId, cardId, externalId: netflix(month).providerTransactionId },
            });
            await setImportedExpenseFixed(prisma, ownerId, id, type === 'FIXED');
        };

        await importCardTransactions(prisma, ownerId, cardId, [netflix('01')]);
        expect(await typeOf('01')).toBe('VARIABLE');
        await mark('01', 'FIXED');
        await importCardTransactions(prisma, ownerId, cardId, [netflix('02')]);
        expect(await typeOf('02')).toBe('FIXED');
        // Only on the owner's card.
        await importCardTransactions(prisma, otherId, otherCardId, [netflix('02')]);
        const theirs = await prisma.expense.findFirstOrThrow({
            where: { userId: otherId, externalId: netflix('02').providerTransactionId },
        });
        expect(theirs.type).toBe('VARIABLE');

        await mark('02', 'VARIABLE');
        await importCardTransactions(prisma, ownerId, cardId, [netflix('03')]);
        expect(await typeOf('03')).toBe('VARIABLE');
        await prisma.expense.deleteMany({ where: { description: 'Netflix.com', userId: { in: [ownerId, otherId] } } });
    });

    it('marks a purchase that repeats in three invoices as fixed, until the user unmarks it', async () => {
        const gym = (month: string) => ({
            providerTransactionId: `gym-${month}-${runId}`,
            description: 'Smart Fit',
            amountInCents: '11990',
            occurredAt: `2027-${month}-05T12:00:00-03:00`,
        });
        const run = (month: string) => importCardTransactions(prisma, ownerId, cardId, [gym(month)]);
        const types = async () =>
            (
                await prisma.expense.findMany({
                    where: { userId: ownerId, cardId, description: 'Smart Fit' },
                    orderBy: { date: 'asc' },
                })
            ).map((expense) => expense.type);

        await run('03');
        expect(await run('04')).toEqual({ importedCount: 1, duplicateCount: 0 });
        // An older invoice imported last completes the three, and the newer ones follow.
        expect(await run('02')).toEqual({ importedCount: 1, duplicateCount: 0, fixedCount: 1 });
        expect(await types()).toEqual(['FIXED', 'FIXED', 'FIXED']);
        expect(await run('05')).toMatchObject({ fixedCount: 1 });

        const may = await prisma.expense.findFirstOrThrow({
            where: { userId: ownerId, externalId: gym('05').providerTransactionId },
        });
        // Unmarked in the edit form, which counts like the invoice's menu.
        await updateOwnedExpense(prisma, ownerId, may.id, {
            description: may.description,
            amountInCents: '11990',
            type: 'VARIABLE',
            paymentMethod: 'CREDIT',
            date: '2027-05-05',
            installments: 1,
        });
        await run('06');
        await run('07');
        expect((await types()).slice(-3)).toEqual(['VARIABLE', 'VARIABLE', 'VARIABLE']);
        await prisma.expense.deleteMany({ where: { description: 'Smart Fit', userId: ownerId } });
    });

    it('categorizes purchases, creates what is missing and learns from the user', async () => {
        const buy = (id: string, description: string) => ({
            providerTransactionId: `${id}-${runId}`,
            description,
            amountInCents: '1000',
            occurredAt: '2027-05-10T12:00:00.000Z',
        });
        const categoryOf = async (id: string) =>
            (
                await prisma.expense.findFirstOrThrow({
                    where: { userId: ownerId, cardId, externalId: `${id}-${runId}` },
                    select: { category: { select: { name: true } } },
                })
            ).category?.name ?? null;
        const count = () => prisma.category.count({ where: { userId: ownerId, type: 'EXPENSE' } });

        // Left by the Netflix purchases above.
        await prisma.category.deleteMany({ where: { userId: ownerId, name: 'Streaming' } });
        const before = await count();
        await importCardTransactions(prisma, ownerId, cardId, [
            buy('food', 'Ifood *Pizza'),
            buy('stream', 'Dm*Spotify'),
            buy('unknown', 'Zxy Comercio'),
        ]);
        expect(await categoryOf('food')).toBe('Alimentação');
        expect(await categoryOf('stream')).toBe('Streaming');
        expect(await categoryOf('unknown')).toBeNull();
        expect(await count()).toBe(before + 1);

        const health = await prisma.category.findFirstOrThrow({ where: { userId: ownerId, name: 'Saúde' } });
        await prisma.expense.updateMany({
            where: { userId: ownerId, externalId: `unknown-${runId}` },
            data: { categoryId: health.id },
        });
        await importCardTransactions(prisma, ownerId, cardId, [buy('unknown2', 'ZXY Comércio')]);
        expect(await categoryOf('unknown2')).toBe('Saúde');
        // Another user learns nothing from it.
        await importCardTransactions(prisma, otherId, otherCardId, [buy('theirs', 'Zxy Comercio')]);
        const theirs = await prisma.expense.findFirstOrThrow({
            where: { userId: otherId, externalId: `theirs-${runId}` },
        });
        expect(theirs.categoryId).toBeNull();
        await prisma.expense.deleteMany({
            where: { externalId: { endsWith: runId }, userId: { in: [ownerId, otherId] } },
        });
    });

    it('imports refunds as negative credits', async () => {
        const refund = {
            providerTransactionId: `refund-${runId}`,
            description: 'Estorno de Loja (teste)',
            amountInCents: '-3550',
            occurredAt: '2026-11-21T12:00:00-03:00',
        };
        expect(await importCardTransactions(prisma, ownerId, cardId, [refund])).toEqual({
            importedCount: 1,
            duplicateCount: 0,
        });
        const saved = await prisma.expense.findFirstOrThrow({
            where: { userId: ownerId, cardId, externalId: refund.providerTransactionId },
        });
        expect(saved.amountInCents).toBe(BigInt(-3550));
        await prisma.expense.delete({ where: { id: saved.id } });
    });
});
