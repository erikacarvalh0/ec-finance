import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Prisma, PrismaClient } from '@prisma/client';
import { matchImportedPayments } from './imported-payments';
import { getInvoicePaymentSummary, recordInvoicePayment } from './payment-service';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Imported payment integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
const line = { id: 'nubank-payment:2026-11-18:10000', paidAt: '2026-11-18', amountInCents: '10000' };

describe('payments read from an imported invoice', () => {
    let userId: string;
    let otherId: string;
    let cardId: string;

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `imported-payment-${runId}@example.test` } })).id;
        otherId = (await prisma.user.create({ data: { email: `imported-payment-other-${runId}@example.test` } })).id;
        const connection = await prisma.bankConnection.create({
            data: { userId, provider: 'MANUAL', externalItemId: `imported-payment-${runId}` },
        });
        const card = await prisma.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: `imported-payment-${runId}`,
                name: 'Test card',
                closingDay: 10,
                dueDay: 20,
            },
        });
        cardId = card.id;
        await prisma.expense.create({
            data: {
                userId,
                cardId,
                source: 'IMPORTED',
                externalId: `charge-${runId}`,
                description: 'Test charge',
                amountInCents: BigInt(10000),
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                date: new Date('2026-11-08T00:00:00.000Z'),
            },
        });
    });

    afterAll(async () => {
        await prisma.user.deleteMany({ where: { id: { in: [userId, otherId].filter(Boolean) } } });
        await prisma.$disconnect();
    });

    it('settles the previous invoice once, however many times the file is imported', async () => {
        const match = await matchImportedPayments(prisma, userId, cardId, '2026-12', [line]);
        expect(match).toMatchObject({ period: '2026-11', status: 'SETTLES' });

        await prisma.$transaction(
            (tx) =>
                recordInvoicePayment(tx, userId, cardId, match.period, {
                    amountInCents: line.amountInCents,
                    paidAt: line.paidAt,
                    idempotencyKey: line.id,
                }),
            { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
        const { summary } = await getInvoicePaymentSummary(prisma, userId, cardId, '2026-11');
        expect(summary.status).toBe('PAID');
        expect((await matchImportedPayments(prisma, userId, cardId, '2026-12', [line])).status).toBe('RECORDED');
    });

    it('finds no invoice when the month before has no charges', async () => {
        expect(await matchImportedPayments(prisma, userId, cardId, '2026-11', [line])).toMatchObject({
            period: '2026-10',
            status: 'NO_INVOICE',
        });
    });

    it("does not read another user's card", async () => {
        await expect(matchImportedPayments(prisma, otherId, cardId, '2026-12', [line])).rejects.toThrow(
            'Card not found',
        );
    });
});
