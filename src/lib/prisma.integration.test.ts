import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from './prisma';

const email = `values-${Date.now()}@example.test`;

afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
});

describe('the app database client', () => {
    it('reports refused records without their values, inside a transaction too', async () => {
        const { id: userId } = await prisma.user.create({ data: { email } });
        const connection = await prisma.bankConnection.create({
            data: { userId, provider: 'MANUAL', externalItemId: userId },
        });
        const data = {
            userId,
            connectionId: connection.id,
            externalAccountId: userId,
            name: 'Cartão da Ana',
            closingDay: 99,
            dueDay: 3,
        };

        // Functions, so that each attempt starts only when it is awaited: a transaction starts at once, and one
        // refused while the other attempt is still running would be an unhandled rejection.
        for (const attempt of [
            () => prisma.creditCard.create({ data }),
            () => prisma.$transaction((tx) => tx.creditCard.create({ data })),
        ]) {
            const error: Error = await attempt().then(
                () => Promise.reject(new Error('expected a refusal')),
                (reason) => reason,
            );
            expect(error.message).toBe('Database error in CreditCard.create: 23514 CreditCard_billing_days_check');
            expect(error.stack).not.toContain('Ana');
        }

        const invalid: Error = await prisma.creditCard.create({ data: { ...data, closingDay: 'Ana' as never } }).then(
            () => Promise.reject(new Error('expected a refusal')),
            (reason) => reason,
        );
        expect(invalid.message).toBe('Invalid arguments in CreditCard.create (closingDay)');
    });
});
