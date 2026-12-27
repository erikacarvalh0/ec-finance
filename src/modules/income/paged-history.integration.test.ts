import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { getPagedIncomeHistory } from './paged-history';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Income history integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const unique = randomUUID();

describe('PostgreSQL income history filtering', () => {
    let ownerId = '';
    let otherId = '';

    beforeAll(async () => {
        const owner = await prisma.user.create({
            data: { email: `income-history-owner-${unique}@example.test` },
        });
        const other = await prisma.user.create({
            data: { email: `income-history-other-${unique}@example.test` },
        });
        ownerId = owner.id;
        otherId = other.id;

        await prisma.income.createMany({
            data: [
                ...Array.from({ length: 23 }, (_, index) => ({
                    userId: ownerId,
                    amountInCents: BigInt(15000 + index),
                    type: 'RECURRING' as const,
                    responsible: 'Tenant Company',
                    description: `Rental payment ${index}`,
                    date: new Date('2026-11-15T00:00:00.000Z'),
                })),
                {
                    userId: ownerId,
                    amountInCents: BigInt(50000),
                    type: 'OTHER' as const,
                },
                {
                    userId: otherId,
                    amountInCents: BigInt(999999),
                    type: 'RECURRING' as const,
                    responsible: 'Tenant Company',
                    description: 'Private rental payment',
                    date: new Date('2026-11-15T00:00:00.000Z'),
                },
            ],
        });
    });

    afterAll(async () => {
        if (ownerId && otherId) {
            await prisma.user.deleteMany({
                where: { id: { in: [ownerId, otherId] } },
            });
        }
        await prisma.$disconnect();
    });

    it('returns stable non-overlapping pages without exposing other owners', async () => {
        const filters = { type: 'RECURRING' as const, search: 'rental', archived: false, size: '10' };
        const first = await getPagedIncomeHistory(prisma, ownerId, filters);
        const second = await getPagedIncomeHistory(prisma, ownerId, { ...filters, page: '2' });
        const third = await getPagedIncomeHistory(prisma, ownerId, { ...filters, page: '3' });

        expect(first).toMatchObject({ total: 23, pages: 3 });
        expect(first.incomes).toHaveLength(10);
        expect(second.incomes).toHaveLength(10);
        expect(third.incomes).toHaveLength(3);
        const all = [...first.incomes, ...second.incomes, ...third.incomes];
        expect(new Set(all.map((item) => item.id)).size).toBe(23);
        expect(all.every((item) => item.userId === ownerId)).toBe(true);
    });

    it('filters by the specified income type and keeps owners isolated', async () => {
        const eventual = await getPagedIncomeHistory(prisma, ownerId, { type: 'OTHER', archived: false });
        expect(eventual.incomes).toHaveLength(1);

        const privateRows = await getPagedIncomeHistory(prisma, otherId, {
            search: 'private',
            archived: false,
        });
        expect(privateRows.incomes).toHaveLength(1);
        expect(privateRows.incomes[0].userId).toBe(otherId);
    });
});
