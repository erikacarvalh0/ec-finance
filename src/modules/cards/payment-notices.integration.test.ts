import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Prisma, PrismaClient } from '@prisma/client';
import { importCardTransactions } from '@/modules/transactions/import';
import { dismissPaymentNotice, keepImportedPayments, listPaymentNotices, settlePaymentNotice } from './payment-notices';
import { getInvoicePaymentSummary } from './payment-service';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Payment notice integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
const period = '2026-11';
const line = { id: 'nubank-payment:2026-11-18:10000', paidAt: '2026-11-18', amountInCents: '10000' };

describe('notices of paid invoices without purchases', () => {
    let userId: string;
    let otherId: string;
    let cardId: string;

    const settle = (registerTotal: boolean, owner = userId) =>
        prisma.$transaction((tx) => settlePaymentNotice(tx, owner, cardId, period, { registerTotal }), {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
    const importPurchase = (amountInCents: string, occurredAt = '2026-11-05T12:00:00-03:00', of = period) =>
        importCardTransactions(
            prisma,
            userId,
            cardId,
            [{ providerTransactionId: `p-${randomUUID()}`, description: 'Purchase', amountInCents, occurredAt }],
            of,
        );
    const summary = async () => (await getInvoicePaymentSummary(prisma, userId, cardId, period)).summary;
    const statuses = async () => (await listPaymentNotices(prisma, userId, period)).map((notice) => notice.status);

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `payment-notice-${runId}@example.test` } })).id;
        otherId = (await prisma.user.create({ data: { email: `payment-notice-other-${runId}@example.test` } })).id;
        const connection = await prisma.bankConnection.create({
            data: { userId, provider: 'MANUAL', externalItemId: `payment-notice-${runId}` },
        });
        cardId = (
            await prisma.creditCard.create({
                data: {
                    userId,
                    connectionId: connection.id,
                    externalAccountId: `payment-notice-${runId}`,
                    name: 'Test card',
                    closingDay: 10,
                    dueDay: 20,
                },
            })
        ).id;
    });

    beforeEach(async () => {
        await prisma.invoicePayment.deleteMany({ where: { userId } });
        await prisma.expense.deleteMany({ where: { userId } });
        await prisma.importedInvoicePayment.deleteMany({ where: { userId } });
        await keepImportedPayments(prisma, userId, cardId, '2026-12', [line]);
    });

    afterAll(async () => {
        await prisma.invoicePayment.deleteMany({ where: { userId } });
        await prisma.expense.deleteMany({ where: { userId } });
        await prisma.user.deleteMany({ where: { id: { in: [userId, otherId].filter(Boolean) } } });
        await prisma.$disconnect();
    });

    it('records only the total as a paid expense of that invoice, once', async () => {
        expect(await statuses()).toEqual(['NO_INVOICE']);
        await settle(true);
        expect(await summary()).toMatchObject({ status: 'PAID', totalInCents: BigInt(10000) });
        expect(await statuses()).toEqual([]);
        await expect(settle(true)).rejects.toThrow('The invoice changed');
        expect(await prisma.expense.count({ where: { userId } })).toBe(1);
    });

    it('replaces the total with the purchases when the invoice is imported', async () => {
        await settle(true);
        expect(await importPurchase('10000')).toMatchObject({ importedCount: 1, replacedTotal: true });
        expect(await summary()).toMatchObject({ status: 'PAID', totalInCents: BigInt(10000) });
    });

    it('shows the difference when the purchases are less than what was paid', async () => {
        await settle(true);
        await importPurchase('7000');
        expect(await summary()).toMatchObject({ totalInCents: BigInt(7000), overpaidInCents: BigInt(3000) });
    });

    it('keeps the total when the imported purchases belong to another invoice', async () => {
        await settle(true);
        await importPurchase('5000', '2026-11-25T12:00:00-03:00');
        await importPurchase('5000', '2026-11-05T12:00:00-03:00', '2026-12');
        expect(await prisma.expense.count({ where: { userId, invoiceTotalFor: period } })).toBe(1);
    });

    it('offers to mark as paid once the purchases are imported, and again if the payment is deleted', async () => {
        await importPurchase('10000');
        expect(await statuses()).toEqual(['SETTLES']);
        await settle(false);
        expect((await summary()).status).toBe('PAID');
        expect(await statuses()).toEqual([]);
        await prisma.invoicePayment.deleteMany({ where: { userId } });
        expect(await statuses()).toEqual(['SETTLES']);
    });

    it('stays dismissed until asked for again', async () => {
        await dismissPaymentNotice(prisma, userId, cardId, period);
        expect(await statuses()).toEqual([]);
        await keepImportedPayments(prisma, userId, cardId, '2026-12', [line]);
        expect(await statuses()).toEqual(['NO_INVOICE']);
    });

    it("never touches another user's card", async () => {
        expect(await listPaymentNotices(prisma, otherId, period)).toEqual([]);
        await expect(keepImportedPayments(prisma, otherId, cardId, '2026-12', [line])).rejects.toThrow(
            'Card not found',
        );
        await expect(settle(true, otherId)).rejects.toThrow('Card not found');
        await expect(dismissPaymentNotice(prisma, otherId, cardId, period)).rejects.toThrow('Notice not found');
    });
});
