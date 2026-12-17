import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { deleteAccount, endAllSessions } from './account';

const prisma = new PrismaClient();

afterAll(async () => {
    await prisma.$disconnect();
});

async function userWithData() {
    const user = await prisma.user.create({ data: { email: `delete-${randomUUID()}@example.com` } });
    const userId = user.id;
    await prisma.session.create({
        data: { userId, sessionToken: randomUUID(), expires: new Date(Date.now() + 3600000) },
    });
    const category = await prisma.category.create({ data: { userId, name: 'Mercado' } });
    const connection = await prisma.bankConnection.create({
        data: { userId, provider: 'MANUAL', externalItemId: userId },
    });
    const card = await prisma.creditCard.create({
        data: {
            userId,
            connectionId: connection.id,
            externalAccountId: userId,
            name: 'Cartão',
            closingDay: 5,
            dueDay: 10,
        },
    });
    await prisma.expense.create({
        data: {
            userId,
            description: 'Feira',
            amountInCents: BigInt(1000),
            paymentMethod: 'CREDIT',
            type: 'VARIABLE',
            date: new Date(),
            categoryId: category.id,
            cardId: card.id,
        },
    });
    await prisma.income.create({
        data: {
            userId,
            description: 'Salário',
            amountInCents: BigInt(5000),
            type: 'OTHER',
            date: new Date(),
            categoryId: category.id,
        },
    });
    await prisma.invoicePayment.create({
        data: {
            userId,
            cardId: card.id,
            period: '2026-12',
            amountInCents: BigInt(1000),
            paidAt: new Date(),
            idempotencyKey: randomUUID(),
        },
    });
    return userId;
}

const owned = async (userId: string) =>
    Promise.all([
        prisma.session.count({ where: { userId } }),
        prisma.category.count({ where: { userId } }),
        prisma.creditCard.count({ where: { userId } }),
        prisma.expense.count({ where: { userId } }),
        prisma.income.count({ where: { userId } }),
        prisma.invoicePayment.count({ where: { userId } }),
    ]);

describe('deleteAccount', () => {
    it("deletes the user and everything they own, and nobody else's data", async () => {
        const doomed = await userWithData();
        const other = await userWithData();
        const before = await owned(other);
        expect(before.every((count) => count > 0)).toBe(true);

        await deleteAccount(prisma, doomed);

        expect(await prisma.user.findUnique({ where: { id: doomed } })).toBeNull();
        expect(await owned(doomed)).toEqual([0, 0, 0, 0, 0, 0]);
        expect(await owned(other)).toEqual(before);

        await prisma.user.delete({ where: { id: other } });
    });
});

describe('endAllSessions', () => {
    it("ends all of the user's sessions and nobody else's", async () => {
        const userId = await userWithData();
        const other = await userWithData();
        await prisma.session.create({
            data: { userId, sessionToken: randomUUID(), expires: new Date(Date.now() + 3600000) },
        });

        await endAllSessions(prisma, userId);

        expect(await prisma.session.count({ where: { userId } })).toBe(0);
        expect(await prisma.session.count({ where: { userId: other } })).toBe(1);
        expect(await prisma.expense.count({ where: { userId } })).toBe(1);

        await prisma.user.deleteMany({ where: { id: { in: [userId, other] } } });
    });
});
