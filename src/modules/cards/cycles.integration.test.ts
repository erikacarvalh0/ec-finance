import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { configureCardCycle, createManualCard, getUserCardInvoice } from './service';
import { createExpense } from '@/modules/finance/service';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Card cycle integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();

// IF-06: the bank moved the closing day; invoices already recorded must not change.
describe('PostgreSQL card cycle change from an invoice on', () => {
    let userId = '';
    let cardId = '';

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `card-cycle-${randomUUID()}@example.test` } })).id;
        cardId = (await createManualCard(prisma, userId, { name: 'Nubank', closingDay: 25, dueDay: 5 })).id;
        for (const [description, date] of [
            ['Mercado', '2027-01-20'],
            ['Farmácia', '2027-01-28'],
            ['Livraria', '2027-02-04'],
        ])
            await createExpense(prisma, userId, {
                description,
                amountInCents: '10000',
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                installments: 1,
                date,
                cardId,
            });
    });

    afterAll(async () => {
        if (userId) await prisma.user.delete({ where: { id: userId } });
        await prisma.$disconnect();
    });

    const descriptions = async (period: string) =>
        (await getUserCardInvoice(prisma, userId, cardId, period)).lines.map((line) => line.description).sort();

    it('asks from which invoice, then keeps the earlier invoices and moves only the later purchases', async () => {
        expect(await descriptions('2027-01')).toEqual(['Mercado']);
        expect(await descriptions('2027-02')).toEqual(['Farmácia', 'Livraria']);

        await expect(configureCardCycle(prisma, userId, cardId, { closingDay: 5, dueDay: 15 })).rejects.toThrow(
            'Informe a partir de qual fatura',
        );
        await configureCardCycle(prisma, userId, cardId, { closingDay: 5, dueDay: 15, effectiveFrom: '2027-02' });

        const january = await getUserCardInvoice(prisma, userId, cardId, '2027-01');
        expect(january.lines.map((line) => line.description)).toEqual(['Mercado']);
        expect(january.dueDate.toISOString().slice(0, 10)).toBe('2027-02-05');
        const february = await getUserCardInvoice(prisma, userId, cardId, '2027-02');
        expect(february.lines.map((line) => line.description).sort()).toEqual(['Farmácia', 'Livraria']);
        expect(february.dueDate.toISOString().slice(0, 10)).toBe('2027-02-15');
    });

    it('refuses a second change that starts before the first one', async () => {
        await expect(
            configureCardCycle(prisma, userId, cardId, { closingDay: 10, dueDay: 20, effectiveFrom: '2027-01' }),
        ).rejects.toThrow('As datas já mudaram depois da fatura de janeiro de 2027');
        await configureCardCycle(prisma, userId, cardId, { closingDay: 10, dueDay: 20, effectiveFrom: '2027-04' });
        expect(
            await prisma.creditCardCycle.findMany({
                where: { cardId },
                orderBy: { untilPeriod: 'asc' },
                select: { untilPeriod: true, closingDay: true, dueDay: true },
            }),
        ).toEqual([
            { untilPeriod: '2027-01', closingDay: 25, dueDay: 5 },
            { untilPeriod: '2027-03', closingDay: 5, dueDay: 15 },
        ]);
    });
});
