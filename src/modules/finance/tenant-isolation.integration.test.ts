import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
    createExpense,
    createIncome,
    createInvestment,
    addInvestmentSnapshot,
    listInvestments,
} from '@/modules/finance/service';
import { endOwnedRecurrence } from '@/modules/finance/end-recurrence';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { getUserCardInvoice, createManualCard } from '@/modules/cards/service';
import { setImportedExpenseFixed } from '@/modules/expenses/fixed';
import { importCardTransactions } from '@/modules/transactions/import';

const databaseUrl = process.env.DATABASE_URL ?? '';

if (!databaseUrl.includes('ec_finance_test')) {
    throw new Error('Integration tests require a dedicated ec_finance_test PostgreSQL database.');
}

const prisma = new PrismaClient();
const runId = randomUUID();

describe('PostgreSQL tenant isolation', () => {
    let ownerId: string;
    let otherUserId: string;
    let ownerConnectionId: string;
    let otherConnectionId: string;
    let ownerCardId: string;
    let otherCardId: string;
    let otherCategoryId: string;
    const imported = (userId: string, cardId: string, externalId: string, description: string, cents: number) => ({
        userId,
        cardId,
        source: 'IMPORTED' as const,
        externalId,
        description,
        amountInCents: BigInt(cents),
        paymentMethod: 'CREDIT' as const,
        type: 'VARIABLE' as const,
        date: new Date('2026-11-10T12:00:00.000Z'),
    });

    beforeAll(async () => {
        const owner = await prisma.user.create({
            data: {
                email: `owner-${runId}@example.test`,
            },
        });
        const otherUser = await prisma.user.create({
            data: {
                email: `other-${runId}@example.test`,
            },
        });

        ownerId = owner.id;
        otherUserId = otherUser.id;

        const ownerConnection = await prisma.bankConnection.create({
            data: {
                userId: ownerId,
                provider: 'test-provider',
                externalItemId: `owner-${runId}`,
            },
        });
        const otherConnection = await prisma.bankConnection.create({
            data: {
                userId: otherUserId,
                provider: 'test-provider',
                externalItemId: `other-${runId}`,
            },
        });

        ownerConnectionId = ownerConnection.id;
        otherConnectionId = otherConnection.id;

        const ownerCard = await prisma.creditCard.create({
            data: {
                userId: ownerId,
                connectionId: ownerConnectionId,
                externalAccountId: `owner-card-${runId}`,
                name: 'Owner credit card',
            },
        });
        const otherCard = await prisma.creditCard.create({
            data: {
                userId: otherUserId,
                connectionId: otherConnectionId,
                externalAccountId: `other-card-${runId}`,
                name: 'Other credit card',
            },
        });

        ownerCardId = ownerCard.id;
        otherCardId = otherCard.id;

        const otherCategory = await prisma.category.create({
            data: {
                userId: otherUserId,
                name: `Other category ${runId}`,
            },
        });
        otherCategoryId = otherCategory.id;

        await prisma.expense.createMany({
            data: [
                imported(ownerId, ownerCardId, `owner-1-${runId}`, 'Owner groceries', 12900),
                imported(ownerId, ownerCardId, `owner-2-${runId}`, 'Owner transport', 2550),
                imported(otherUserId, otherCardId, `other-1-${runId}`, 'Other private purchase', 89900),
            ],
        });
    });

    afterAll(async () => {
        if (ownerId && otherUserId) {
            await prisma.user.deleteMany({
                where: {
                    id: {
                        in: [ownerId, otherUserId],
                    },
                },
            });
        }
        await prisma.$disconnect();
    });

    it('rejects an expense on another user credit card', async () => {
        await expect(
            prisma.expense.create({ data: imported(ownerId, otherCardId, `invalid-card-${runId}`, 'Invalid', 100) }),
        ).rejects.toThrow();
    });

    it('rejects an expense in another user category', async () => {
        await expect(
            prisma.expense.create({
                data: {
                    ...imported(ownerId, ownerCardId, `invalid-category-${runId}`, 'Invalid', 100),
                    categoryId: otherCategoryId,
                },
            }),
        ).rejects.toThrow();
    });

    it('requires an imported expense to carry its card and identifier, and a manual one not to', async () => {
        const base = imported(ownerId, ownerCardId, `identity-${runId}`, 'Identity', 100);
        await expect(prisma.expense.create({ data: { ...base, externalId: null } })).rejects.toThrow();
        await expect(prisma.expense.create({ data: { ...base, cardId: null } })).rejects.toThrow();
        await expect(prisma.expense.create({ data: { ...base, source: 'MANUAL' } })).rejects.toThrow();
    });

    it('rejects linking a credit card to another user bank connection', async () => {
        await expect(
            prisma.creditCard.create({
                data: {
                    userId: ownerId,
                    connectionId: otherConnectionId,
                    externalAccountId: `invalid-connection-${runId}`,
                    name: 'Invalid ownership',
                },
            }),
        ).rejects.toThrow();
    });
    it('persists expenses and incomes only for their owner', async () => {
        const expense = await createExpense(prisma, ownerId, {
            description: 'Electricity',
            amountInCents: '15000',
            type: 'FIXED',
            paymentMethod: 'AUTOMATIC_DEBIT',
            date: '2026-11-15',
        });
        const income = await createIncome(prisma, ownerId, {
            type: 'RECURRING',
            amountInCents: '250000',
            responsible: 'Tenant',
            description: 'Monthly rental payment',
            date: '2026-11-15',
        });

        expect(expense.installments).toBe(1);
        expect(income.responsible).toBe('Tenant');
        // Only the other user's own imported purchase.
        expect(await prisma.expense.count({ where: { userId: otherUserId } })).toBe(1);
        expect(await prisma.income.count({ where: { userId: otherUserId } })).toBe(0);
    });

    it('stores investment valuations chronologically and protects other owners', async () => {
        const investment = await createInvestment(prisma, ownerId, {
            name: 'Emergency caixinha',
        });

        await addInvestmentSnapshot(prisma, ownerId, investment.id, {
            amountInCents: '100000',
            recordedAt: '2026-11-10',
        });
        await addInvestmentSnapshot(prisma, ownerId, investment.id, {
            amountInCents: '95000',
            recordedAt: '2026-11-15',
        });

        const investments = await listInvestments(prisma, ownerId);
        const owned = investments.find((item) => item.id === investment.id);

        expect(owned?.snapshots.map((item) => item.amountInCents)).toEqual([BigInt(100000), BigInt(95000)]);
        expect(await listInvestments(prisma, otherUserId)).toEqual([]);

        await expect(
            addInvestmentSnapshot(prisma, otherUserId, investment.id, {
                amountInCents: '500',
                recordedAt: '2026-11-16',
            }),
        ).rejects.toThrow('Investment not found');
    });

    it('marks only the owner’s imported purchase as fixed, and imports keep it so', async () => {
        const purchase = await prisma.expense.findFirstOrThrow({
            where: { userId: ownerId, externalId: `owner-1-${runId}` },
        });
        await expect(setImportedExpenseFixed(prisma, otherUserId, purchase.id, true)).rejects.toThrow();
        await setImportedExpenseFixed(prisma, ownerId, purchase.id, true);
        await importCardTransactions(prisma, ownerId, ownerCardId, [
            {
                providerTransactionId: `owner-1-${runId}`,
                description: 'Owner groceries',
                amountInCents: '12900',
                occurredAt: '2026-11-10T12:00:00.000Z',
            },
        ]);
        expect(await prisma.expense.findUniqueOrThrow({ where: { id: purchase.id } })).toMatchObject({ type: 'FIXED' });
    });

    it('forecasts installments and recurring income without leaking tenant data', async () => {
        const installment = await createExpense(prisma, ownerId, {
            description: `Planned purchase ${runId}`,
            amountInCents: '10001',
            type: 'VARIABLE',
            paymentMethod: 'CREDIT',
            installments: 3,
            date: '2026-11-15',
        });
        const recurring = await createIncome(prisma, ownerId, {
            type: 'RECURRING',
            amountInCents: '25000',
            responsible: 'Tenant',
            description: `Recurring payment ${runId}`,
            date: '2026-12-10',
        });
        await createExpense(prisma, otherUserId, {
            description: 'Other user private expense',
            amountInCents: '90000',
            type: 'VARIABLE',
            paymentMethod: 'PIX',
            date: '2026-11-15',
        });

        const start = new Date('2026-11-01T00:00:00.000Z');
        const ownerMonths = await getUserCashflowForecast(prisma, ownerId, start, 3);
        const otherMonths = await getUserCashflowForecast(prisma, otherUserId, start, 3);

        expect(
            ownerMonths.map((month) => month.expenses.find((item) => item.sourceId === installment.id)?.amountInCents),
        ).toEqual([BigInt(3334), BigInt(3334), BigInt(3333)]);
        expect(ownerMonths.map((month) => month.incomes.some((item) => item.sourceId === recurring.id))).toEqual([
            false,
            true,
            true,
        ]);
        expect(
            ownerMonths.every((month) =>
                month.expenses.every((item) => item.description !== 'Other user private expense'),
            ),
        ).toBe(true);
        expect(otherMonths.every((month) => month.expenses.every((item) => item.sourceId !== installment.id))).toBe(
            true,
        );
    });

    it('ends recurring expenses without removing existing source records', async () => {
        const fixed = await prisma.expense.create({
            data: {
                userId: ownerId,
                description: 'Monthly internet',
                amountInCents: BigInt(9900),
                paymentMethod: 'AUTOMATIC_DEBIT',
                type: 'FIXED',
                date: new Date('2026-11-10T00:00:00.000Z'),
            },
        });

        await endOwnedRecurrence(prisma, ownerId, 'expense', fixed.id, '2026-12-31');

        const months = await getUserCashflowForecast(prisma, ownerId, new Date('2026-11-01T00:00:00.000Z'), 4);

        expect(months.map((month) => month.expenses.some((expense) => expense.sourceId === fixed.id))).toEqual([
            true,
            true,
            false,
            false,
        ]);

        expect(await prisma.expense.findUnique({ where: { id: fixed.id } })).not.toBeNull();
    });

    it('blocks editing another user records through the service', async () => {
        const expense = await prisma.expense.create({
            data: {
                userId: otherUserId,
                description: 'Private expense',
                amountInCents: BigInt(10000),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
            },
        });

        await expect(
            updateOwnedExpense(prisma, ownerId, expense.id, {
                description: 'Modified',
                amountInCents: '200',
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                installments: 1,
            }),
        ).rejects.toThrow('Record not found');

        const actual = await prisma.expense.findUniqueOrThrow({
            where: { id: expense.id },
        });

        expect(actual.amountInCents).toBe(BigInt(10000));
    });

    it('creates an owner-scoped manual card and assigns installment expenses to invoice months', async () => {
        const card = await createManualCard(prisma, ownerId, {
            name: 'Manual test card',
            closingDay: 10,
            dueDay: 20,
        });

        expect(card.name).toBe('Manual test card');

        const expense = await createExpense(prisma, ownerId, {
            description: 'Three installment laptop',
            amountInCents: '10001',
            paymentMethod: 'CREDIT',
            type: 'VARIABLE',
            installments: 3,
            date: '2026-11-09',
            cardId: card.id,
        });

        const invoice = await getUserCardInvoice(prisma, ownerId, card.id, '2026-12');

        expect(invoice.lines.find((line) => line.id === `${expense.id}:2`))?.toEqual(
            expect.objectContaining({
                amountInCents: BigInt(3334),
                installmentLabel: '2/3',
            }),
        );

        await expect(getUserCardInvoice(prisma, otherUserId, card.id, '2026-12')).rejects.toThrow('Card not found');
    });
});
