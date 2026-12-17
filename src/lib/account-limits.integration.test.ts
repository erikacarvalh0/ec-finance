import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createExpense } from '@/modules/finance/service';
import { importCardTransactions } from '@/modules/transactions/import';
import { ACCOUNT_LIMITS } from './account-limits';

const prisma = new PrismaClient();
const { max } = ACCOUNT_LIMITS.expense;
const expense = {
    description: 'Feira',
    amountInCents: '1000',
    paymentMethod: 'PIX',
    type: 'VARIABLE',
    date: '2026-12-01',
} as const;
let full: string;
let other: string;

beforeAll(async () => {
    [full, other] = (await Promise.all([1, 2].map(() => prisma.user.create({ data: {} })))).map((user) => user.id);
    await prisma.expense.createMany({
        data: Array.from({ length: max - 1 }, () => ({
            userId: full,
            description: 'Feira',
            amountInCents: BigInt(1000),
            paymentMethod: 'PIX' as const,
            type: 'VARIABLE' as const,
            date: new Date('2026-12-01T00:00:00.000Z'),
        })),
    });
}, 60000);
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [full, other] } } });
    await prisma.$disconnect();
}, 60000);

describe('account limits', () => {
    it('accepts the last record, then refuses new and imported ones until some are deleted', async () => {
        const connection = await prisma.bankConnection.create({
            data: { userId: full, provider: 'MANUAL', externalItemId: full },
        });
        const card = await prisma.creditCard.create({
            data: { userId: full, connectionId: connection.id, externalAccountId: full, name: 'Cartão' },
        });
        const last = await createExpense(prisma, full, expense);

        await expect(createExpense(prisma, full, expense)).rejects.toThrow(
            'Sua conta chegou ao limite de 20.000 despesas.',
        );
        const purchase = {
            providerTransactionId: 'one-too-many',
            description: 'Feira',
            amountInCents: '1000',
            occurredAt: '2026-12-01T12:00:00.000Z',
        };
        await expect(importCardTransactions(prisma, full, card.id, [purchase])).rejects.toThrow('limite');
        expect(await prisma.expense.count({ where: { userId: full } })).toBe(max);

        await expect(createExpense(prisma, other, expense)).resolves.toBeTruthy();
        await prisma.expense.delete({ where: { id: last.id } });
        await expect(createExpense(prisma, full, expense)).resolves.toBeTruthy();
    }, 60000);
});
