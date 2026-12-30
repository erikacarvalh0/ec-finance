import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaClient, type Prisma } from '@prisma/client';
import { updateOwnedExpense } from './edit-record';
import { getUserLedger } from '@/modules/ledger/repository';
import { getUserCardInvoice } from '@/modules/cards/service';
import { updateForecastOccurrence } from '@/modules/forecast/occurrences';
import { currentMonthStart } from '@/lib/local-date';
import { monthFromIndex, monthIndex, periodKey, periodStart } from '@/lib/period';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Editing an expense from a month requires ec_finance_test.');
}
const prisma = new PrismaClient();
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const owners: string[] = [];

describe('PostgreSQL expense edited from a month on', () => {
    let userId = '';
    let cardId = '';

    // Each test has its own account, so the ledger only has its expense.
    async function account() {
        userId = (await prisma.user.create({ data: { email: `edit-from-${randomUUID()}@example.test` } })).id;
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
    const from = (month: string, chargeMonth = month) => ({ from: { month, chargeMonth } });

    /** "month: date amount method status" of every charge, as the expenses page shows them. */
    async function months(start: string, count: number) {
        const ledger = await getUserLedger(prisma, userId, periodStart(start), count);
        return ledger.flatMap(({ period, expenses }) =>
            expenses.map((entry) =>
                [
                    `${period}:`,
                    entry.dueDate.toISOString().slice(8, 10),
                    entry.effectiveAmountInCents,
                    entry.paymentMethod,
                    entry.status,
                ].join(' '),
            ),
        );
    }
    const paid = { '2026-10': 'SETTLED', '2026-11': 'SETTLED', '2026-12': 'SETTLED' } as const;

    afterEach(() => {
        vi.useRealTimers();
    });

    it('changes the payment method from the month on, paid months included', async () => {
        // An automatic debit is paid from its due date on.
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T15:00:00Z') });
        const id = await luz({}, paid);
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            paymentMethod: 'AUTOMATIC_DEBIT',
            date: '2026-12-30',
            endsOn: '2028-10-30',
            ...from('2026-12'),
        });
        expect(await months('2026-10', 4)).toEqual([
            '2026-10: 30 16000 PIX SETTLED',
            '2026-11: 30 16000 PIX SETTLED',
            '2026-12: 30 16000 AUTOMATIC_DEBIT SETTLED',
            '2027-01: 30 16000 AUTOMATIC_DEBIT PENDING',
        ]);
    });

    it('changes the amount from the month on, and keeps a canceled month canceled', async () => {
        const id = await luz({}, { ...paid, '2027-01': 'CANCELED' });
        await prisma.expenseOccurrence.updateMany({
            where: { expenseId: id, status: 'SETTLED' },
            data: { actualAmountInCents: BigInt(16000) },
        });
        await updateOwnedExpense(prisma, userId, id, { ...edit, amountInCents: '18000', ...from('2026-12') });
        expect(await months('2026-10', 5)).toEqual([
            '2026-10: 30 16000 PIX SETTLED',
            '2026-11: 30 16000 PIX SETTLED',
            '2026-12: 30 18000 PIX SETTLED',
            '2027-01: 30 0 PIX CANCELED',
            // The 30th does not become the 28th after February.
            '2027-02: 28 18000 PIX PENDING',
        ]);
    });

    it('changes every month when edited in the first one', async () => {
        const id = await luz({}, paid);
        const saved = await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            amountInCents: '18000',
            date: '2026-10-30',
            ...from('2026-10'),
        });
        expect(saved.id).toBe(id);
        expect(await months('2026-10', 3)).toEqual([
            '2026-10: 30 18000 PIX SETTLED',
            '2026-11: 30 18000 PIX SETTLED',
            '2026-12: 30 18000 PIX SETTLED',
        ]);
    });

    it('keeps the day when edited in a shorter month, and can be split again', async () => {
        const id = await luz({ date: day('2026-12-31') });
        const second = await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            description: 'Energia',
            date: '2027-02-28',
            ...from('2027-02'),
        });
        const third = await updateOwnedExpense(prisma, userId, second.id, {
            ...edit,
            amountInCents: '20000',
            date: '2027-03-15',
            ...from('2027-03'),
        });
        // Its own first month: edited in place, without touching February.
        const again = await updateOwnedExpense(prisma, userId, third.id, {
            ...edit,
            amountInCents: '21000',
            date: '2027-02-10',
            ...from('2027-03'),
        });
        expect(again.id).toBe(third.id);
        expect(await months('2027-01', 4)).toEqual([
            '2027-01: 31 16000 PIX PENDING',
            '2027-02: 28 16000 PIX PENDING',
            '2027-03: 10 21000 PIX PENDING',
            '2027-04: 10 21000 PIX PENDING',
        ]);
    });

    it('moves to the card invoice from the month on', async () => {
        const id = await luz({ date: day('2026-10-10') }, paid);
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            paymentMethod: 'CREDIT',
            cardId,
            date: '2026-12-10',
            ...from('2026-12'),
        });
        expect(await months('2026-10', 4)).toEqual([
            '2026-10: 10 16000 PIX SETTLED',
            '2026-11: 10 16000 PIX SETTLED',
            '2026-12: 05 16000 CREDIT PENDING',
            '2027-01: 05 16000 CREDIT PENDING',
        ]);
        const invoice = async (period: string) =>
            (await getUserCardInvoice(prisma, userId, cardId, period)).totalInCents;
        expect(await invoice('2026-11')).toBe(BigInt(0));
        expect(await invoice('2026-12')).toBe(BigInt(16000));
    });

    it('leaves the card without adding a charge to an earlier month', async () => {
        // Bought on the 30th, after the card closes: October's purchase is on November's invoice.
        const id = await luz({ paymentMethod: 'CREDIT', cardId: null });
        await prisma.expense.update({ where: { id }, data: { cardId } });
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            date: '2026-11-30',
            ...from('2026-12', '2026-11'),
        });
        expect((await months('2026-10', 4)).map((line) => line.replace(/ \d\d /, ' '))).toEqual([
            '2026-11: 16000 CREDIT PENDING',
            '2026-12: 16000 PIX PENDING',
            '2027-01: 16000 PIX PENDING',
        ]);
    });

    it('stops repeating from the month on, keeping the months before', async () => {
        const id = await luz({}, paid);
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            type: 'VARIABLE',
            date: '2026-12-30',
            ...from('2026-12'),
        });
        expect(await months('2026-10', 4)).toEqual([
            '2026-10: 30 16000 PIX SETTLED',
            '2026-11: 30 16000 PIX SETTLED',
            '2026-12: 30 16000 PIX SETTLED',
        ]);
    });

    it('edits a whole installment purchase, whose paid installments stay paid', async () => {
        const id = await luz({ type: 'VARIABLE', installments: 3, date: day('2026-10-05') }, { '2026-10': 'SETTLED' });
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            type: 'VARIABLE',
            installments: 3,
            amountInCents: '30000',
            date: '2026-11-05',
        });
        expect(await months('2026-10', 5)).toEqual([
            '2026-11: 05 10000 PIX SETTLED',
            '2026-12: 05 10000 PIX PENDING',
            '2027-01: 05 10000 PIX PENDING',
        ]);
    });

    it("refuses another account's expense and a month it does not charge", async () => {
        const id = await luz({ endsOn: day('2026-12-15') });
        await expect(updateOwnedExpense(prisma, 'someone-else', id, { ...edit, ...from('2026-11') })).rejects.toThrow(
            'Record not found',
        );
        await expect(updateOwnedExpense(prisma, userId, id, { ...edit, ...from('2027-01') })).rejects.toThrow(
            'does not charge in this month',
        );
        // It ends on the 15th, with that month's charge on the 30th.
        await updateOwnedExpense(prisma, userId, id, {
            ...edit,
            date: '2026-12-30',
            endsOn: '2026-12-15',
            ...from('2026-12'),
        });
        expect(await months('2026-10', 4)).toHaveLength(3);
    });

    describe('automatic debit', () => {
        // Due on the 10th since three months ago: debited until last month, and not yet next month.
        const now = periodKey(currentMonthStart());
        const month = (offset: number) => periodKey(monthFromIndex(monthIndex(periodStart(now)) + offset));
        const debit = (marks: Parameters<typeof luz>[1] = {}) =>
            luz({ paymentMethod: 'AUTOMATIC_DEBIT', date: day(month(-3) + '-10') }, marks);
        const ledgerOf = async (offset: number) =>
            (await getUserLedger(prisma, userId, periodStart(month(offset)), 1))[0].expenses.map(
                (item) => `${item.paymentMethod} ${item.status}`,
            );
        const setStatus = (id: string, offset: number, status: 'PENDING' | 'SETTLED' | 'CANCELED') =>
            updateForecastOccurrence(prisma, userId, 'expense', id, { month: month(offset), status });
        const toPix = (offset: number) => ({
            ...edit,
            date: month(offset) + '-10',
            paymentMethod: 'PIX' as const,
            from: { month: month(offset), chargeMonth: month(offset) },
        });

        it('keeps paid the months it already paid when it changes to Pix', async () => {
            const id = await debit({ [month(-1)]: 'CANCELED' });
            await updateOwnedExpense(prisma, userId, id, toPix(-2));
            expect(await ledgerOf(-3)).toEqual(['AUTOMATIC_DEBIT SETTLED']);
            expect(await ledgerOf(-2)).toEqual(['PIX SETTLED']);
            expect(await ledgerOf(-1)).toEqual(['PIX CANCELED']);
            expect(await ledgerOf(1)).toEqual(['PIX PENDING']);
        });

        it('keeps them paid when edited in its first month too', async () => {
            const id = await debit();
            await updateOwnedExpense(prisma, userId, id, toPix(-3));
            expect(await ledgerOf(-3)).toEqual(['PIX SETTLED']);
            expect(await ledgerOf(-1)).toEqual(['PIX SETTLED']);
            expect(await ledgerOf(1)).toEqual(['PIX PENDING']);
        });

        it('writes no marks for an edit that keeps the payment method', async () => {
            const id = await debit();
            await updateOwnedExpense(prisma, userId, id, { ...toPix(-3), paymentMethod: 'AUTOMATIC_DEBIT' });
            expect(await prisma.expenseOccurrence.count({ where: { userId } })).toBe(0);
        });

        it('stays pending once marked as failed, and can be paid again', async () => {
            const id = await debit();
            await setStatus(id, -1, 'PENDING');
            expect(await ledgerOf(-1)).toEqual(['AUTOMATIC_DEBIT PENDING']);
            await setStatus(id, -1, 'SETTLED');
            expect(await ledgerOf(-1)).toEqual(['AUTOMATIC_DEBIT SETTLED']);
        });

        it('is paid on its own again after an early payment is undone or a canceled month is restored', async () => {
            const id = await debit();
            await setStatus(id, 1, 'SETTLED');
            expect(await ledgerOf(1)).toEqual(['AUTOMATIC_DEBIT SETTLED']);
            await setStatus(id, 1, 'PENDING');
            expect(await ledgerOf(1)).toEqual(['AUTOMATIC_DEBIT PENDING']);
            await setStatus(id, -1, 'CANCELED');
            expect(await ledgerOf(-1)).toEqual(['AUTOMATIC_DEBIT CANCELED']);
            await setStatus(id, -1, 'PENDING');
            expect(await ledgerOf(-1)).toEqual(['AUTOMATIC_DEBIT SETTLED']);
            expect(await prisma.expenseOccurrence.count({ where: { userId } })).toBe(0);
        });
    });
});
