import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createManualCard, getUserCardInvoice } from '@/modules/cards/service';
import { createExpense, createIncome } from '@/modules/finance/service';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { listExpenseTableRecords } from '@/modules/expenses/table-history';
import { getUserLedger } from './repository';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Ledger integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

// Cash basis: every screen adds up a month from the same entries, card purchases in the month their invoice is due.
describe('PostgreSQL month ledger', () => {
    let userId = '';
    let cardId = '';

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `ledger-${randomUUID()}@example.test` } })).id;
        // Closes on the 25th, due on the 5th: a purchase on Oct 20 is in the October invoice, due Nov 5.
        // Paid when due, that invoice counts in November.
        cardId = (
            await createManualCard(prisma, userId, { name: 'Nubank', closingDay: 25, dueDay: 5, paymentMonth: 'DUE' })
        ).id;
        const expense = (description: string, fields: Record<string, unknown>) =>
            createExpense(prisma, userId, {
                description,
                amountInCents: '10000',
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                installments: 1,
                ...fields,
            } as Parameters<typeof createExpense>[2]);
        await expense('Aluguel', { type: 'FIXED', date: '2026-09-10' });
        await expense('TV', {
            paymentMethod: 'CREDIT',
            cardId,
            installments: 2,
            date: '2026-10-20',
            amountInCents: '30000',
        });
        await expense('Streaming', {
            paymentMethod: 'CREDIT',
            cardId,
            type: 'FIXED',
            date: '2026-09-01',
            amountInCents: '5000',
        });
        const archived = await expense('Arquivada', { paymentMethod: 'CREDIT', cardId, date: '2026-10-21' });
        await prisma.expense.update({ where: { id: archived.id }, data: { archivedAt: new Date() } });
        await prisma.expense.create({
            data: {
                userId,
                cardId,
                source: 'IMPORTED',
                externalId: 'p1',
                description: 'FARMACIA',
                amountInCents: BigInt(2500),
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                date: day('2026-10-02'),
            },
        });
        await createIncome(prisma, userId, {
            type: 'RECURRING',
            amountInCents: '500000',
            description: 'Salário',
            date: '2026-08-05',
        } as Parameters<typeof createIncome>[2]);
    });

    afterAll(async () => {
        if (userId) await prisma.user.delete({ where: { id: userId } });
        await prisma.$disconnect();
    });

    it('counts card purchases when their invoice is due, and matches the invoice', async () => {
        const [november] = await getUserLedger(prisma, userId, day('2026-11-01'), 1);
        const invoice = await getUserCardInvoice(prisma, userId, cardId, '2026-10');
        const card = november.expenses.filter((entry) => entry.invoice);
        expect(card.map((entry) => entry.description).sort()).toEqual(['FARMACIA', 'Streaming', 'TV']);
        expect(card.reduce((sum, entry) => sum + entry.amountInCents, BigInt(0))).toBe(invoice.totalInCents);
        // Aluguel 100,00 + TV 150,00 + Streaming 50,00 + Farmácia 25,00.
        expect(november.expenseTotalInCents).toBe(BigInt(32500));
        expect(november.balanceInCents).toBe(BigInt(500000 - 32500));
    });

    it('gives the report, the expense table and the ledger the same month', async () => {
        const [report] = await getUserMonthlyCashflowReport(prisma, userId, day('2026-11-01'), 1);
        const rows = await listExpenseTableRecords(prisma, userId, { month: '2026-11' });
        expect(report.expenseInCents).toBe(BigInt(32500));
        expect(rows.reduce((sum, row) => sum + row.entry.effectiveAmountInCents, BigInt(0))).toBe(
            report.expenseInCents,
        );
    });

    it('settles the card purchases once their invoice is paid in full', async () => {
        await prisma.invoicePayment.create({
            data: {
                userId,
                cardId,
                period: '2026-10',
                idempotencyKey: randomUUID(),
                amountInCents: BigInt(22500),
                paidAt: day('2026-11-05'),
            },
        });
        const [november] = await getUserLedger(prisma, userId, day('2026-11-01'), 1);
        expect(november.settledExpenseInCents).toBe(BigInt(22500));
        expect(november.pendingExpenseInCents).toBe(BigInt(10000));
    });

    it('counts the same invoice in the month it closes when the card is paid then', async () => {
        await prisma.creditCard.update({ where: { id: cardId }, data: { paymentMonth: 'CLOSING' } });
        const [october, november] = await getUserLedger(prisma, userId, day('2026-10-01'), 2);
        const card = october.expenses.filter((entry) => entry.invoice);
        expect(card.map((entry) => entry.description).sort()).toEqual(['FARMACIA', 'Streaming', 'TV']);
        expect(card.every((entry) => entry.invoice?.period === '2026-10' && entry.status === 'SETTLED')).toBe(true);
        // Aluguel 100,00 + the October invoice 225,00 (paid).
        expect(october.expenseTotalInCents).toBe(BigInt(32500));
        // November has the November invoice: TV's second installment and Streaming.
        expect(
            november.expenses
                .filter((entry) => entry.invoice)
                .map((entry) => entry.description)
                .sort(),
        ).toEqual(['Streaming', 'TV']);
    });
});
