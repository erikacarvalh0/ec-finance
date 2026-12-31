import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient, type Prisma } from '@prisma/client';
import { updateOwnedExpense } from '@/modules/finance/edit-record';
import { getCardLimitOverview } from '@/modules/cards/limits';
import { setExpenseArchived } from './archive';
import { getUserLedger } from '@/modules/ledger/repository';
import { periodStart } from '@/lib/period';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Archiving an expense from a month requires ec_finance_test.');
}
const prisma = new PrismaClient();
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const owners: string[] = [];

describe('PostgreSQL expense archived from a month on', () => {
    let userId = '';
    let cardId = '';

    // Each test has its own account, so the ledger only has its expense.
    async function account() {
        userId = (await prisma.user.create({ data: { email: `archive-from-${randomUUID()}@example.test` } })).id;
        owners.push(userId);
        const connection = await prisma.bankConnection.create({
            data: { userId, provider: 'manual', externalItemId: userId },
        });
        cardId = (
            await prisma.creditCard.create({
                data: {
                    userId,
                    connectionId: connection.id,
                    externalAccountId: `manual:${userId}`,
                    name: 'Cartão',
                    closingDay: 28,
                    dueDay: 5,
                },
            })
        ).id;
    }
    beforeAll(async () => {
        await prisma.$connect();
    });
    afterAll(async () => {
        await prisma.expense.deleteMany({ where: { userId: { in: owners } } });
        await prisma.user.deleteMany({ where: { id: { in: owners } } });
        await prisma.$disconnect();
    });

    async function luz(
        data: Partial<Prisma.ExpenseUncheckedCreateInput> = {},
        marks: Record<string, 'SETTLED' | 'CANCELED'> = {},
    ) {
        await account();
        const expense = await prisma.expense.create({
            data: {
                userId,
                description: 'Luz',
                amountInCents: BigInt(16000),
                type: 'FIXED',
                paymentMethod: 'PIX',
                date: day('2026-10-30'),
                ...data,
            },
        });
        await prisma.expenseOccurrence.createMany({
            data: Object.entries(marks).map(([month, status]) => ({
                userId,
                expenseId: expense.id,
                dueMonth: periodStart(month),
                status,
            })),
        });
        return expense.id;
    }
    const edit = {
        description: 'Luz',
        amountInCents: '16000',
        type: 'FIXED' as const,
        paymentMethod: 'PIX' as const,
        installments: 1,
    };
    const from = (month: string, chargeMonth = month) => ({ month, chargeMonth });

    /** "month: date amount installment status" of every charge, as the expenses page shows them. */
    async function months(start: string, count: number, archived = false) {
        const ledger = await getUserLedger(prisma, userId, periodStart(start), count, { archived });
        return ledger.flatMap(({ period, expenses }) =>
            expenses.map((entry) =>
                [
                    `${period}:`,
                    entry.dueDate.toISOString().slice(8, 10),
                    entry.effectiveAmountInCents,
                    `${entry.installmentNumber}/${entry.installmentCount}`,
                    entry.status,
                ].join(' '),
            ),
        );
    }
    const paid = { '2026-10': 'SETTLED', '2026-11': 'SETTLED', '2026-12': 'SETTLED' } as const;

    const theArchived = () => prisma.expense.findFirstOrThrow({ where: { userId, archivedAt: { not: null } } });

    it('keeps the months before, and restores the rest with its paid months', async () => {
        const id = await luz({}, paid);
        expect(await setExpenseArchived(prisma, 'someone-else', id, true, from('2026-12'))).toBe(false);
        expect(await setExpenseArchived(prisma, userId, id, true, from('2026-12'))).toBe(true);
        const before = ['2026-10: 30 16000 1/1 SETTLED', '2026-11: 30 16000 1/1 SETTLED'];
        const rest = ['2026-12: 30 16000 1/1 SETTLED', '2027-01: 30 16000 1/1 PENDING'];
        expect(await months('2026-10', 4)).toEqual(before);
        expect(await months('2026-10', 4, true)).toEqual(rest);

        await setExpenseArchived(prisma, userId, (await theArchived()).id, false);
        expect(await months('2026-10', 4)).toEqual([...before, ...rest]);
        expect(await months('2026-10', 4, true)).toEqual([]);
    });

    it('archives everything in its first month, and a one-off whole', async () => {
        for (const type of ['FIXED', 'VARIABLE'] as const) {
            const id = await luz({ type }, { '2026-10': 'SETTLED' });
            await setExpenseArchived(prisma, userId, id, true, from('2026-10'));
            expect(await months('2026-10', 3)).toEqual([]);
            expect(await prisma.expense.count({ where: { userId } })).toBe(1);
        }
    });

    it('archives the last installments, which keep their numbers when edited or restored', async () => {
        const id = await luz(
            { type: 'VARIABLE', installments: 4, amountInCents: BigInt(40000), date: day('2026-10-05') },
            { '2026-10': 'SETTLED' },
        );
        await setExpenseArchived(prisma, userId, id, true, from('2026-12'));
        expect(await months('2026-10', 5)).toEqual(['2026-10: 05 10000 1/4 SETTLED', '2026-11: 05 10000 2/4 PENDING']);
        expect(await months('2026-10', 5, true)).toEqual([
            '2026-12: 05 10000 3/4 PENDING',
            '2027-01: 05 10000 4/4 PENDING',
        ]);

        // Editing the part that stayed does not bring the archived installments back.
        const plan = { ...edit, type: 'VARIABLE' as const, amountInCents: '40000', installments: 4 };
        await updateOwnedExpense(prisma, userId, id, {
            ...plan,
            description: 'Curso',
            date: '2026-10-05',
            endsOn: null,
        });
        expect(await months('2026-10', 5)).toHaveLength(2);

        const restId = (await theArchived()).id;
        await setExpenseArchived(prisma, userId, restId, false);
        await updateOwnedExpense(prisma, userId, restId, { ...plan, date: '2026-10-20' });
        expect(await months('2026-10', 5)).toEqual([
            '2026-10: 05 10000 1/4 SETTLED',
            '2026-11: 05 10000 2/4 PENDING',
            '2026-12: 20 10000 3/4 PENDING',
            '2027-01: 20 10000 4/4 PENDING',
        ]);
        // No longer in installments: a single charge in its first month, still paid.
        await prisma.expenseOccurrence.create({
            data: { userId, expenseId: restId, dueMonth: day('2026-12-01'), status: 'SETTLED' },
        });
        await updateOwnedExpense(prisma, userId, restId, { ...plan, installments: 1, date: '2026-10-20' });
        expect((await months('2026-10', 5)).slice(2)).toEqual(['2026-12: 20 40000 1/1 SETTLED']);
    });

    it('takes the archived installments of a card purchase off its limit', async () => {
        const id = await luz({
            type: 'VARIABLE',
            installments: 4,
            amountInCents: BigInt(40000),
            date: day('2026-10-05'),
        });
        await prisma.expense.update({ where: { id }, data: { paymentMethod: 'CREDIT', cardId } });
        await prisma.creditCard.update({ where: { id: cardId }, data: { creditLimitInCents: BigInt(100000) } });
        const available = async () => (await getCardLimitOverview(prisma, userId, cardId))?.estimatedAvailableInCents;
        expect(await available()).toBe(BigInt(60000));
        await setExpenseArchived(prisma, userId, id, true, from('2026-12'));
        expect(await available()).toBe(BigInt(80000));
        await setExpenseArchived(prisma, userId, (await theArchived()).id, false);
        expect(await available()).toBe(BigInt(60000));
    });
});
