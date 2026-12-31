import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient, type Prisma } from '@prisma/client';
import { getUserLedger } from '@/modules/ledger/repository';
import { bulkReclassifyExpenses } from './bulk-category';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Dedicated integration database required');
}
const prisma = new PrismaClient();
const users: string[] = [];
afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
});
describe('bulk classification transaction', () => {
    it('rolls back the owned update when a foreign expense is included', async () => {
        const owner = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
        users.push(owner.id);
        const foreign = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
        users.push(foreign.id);
        const category = await prisma.category.create({ data: { userId: owner.id, name: 'Food' } });
        const create = (userId: string) =>
            prisma.expense.create({
                data: {
                    userId,
                    description: 'Purchase',
                    amountInCents: BigInt(100),
                    paymentMethod: 'PIX',
                    type: 'VARIABLE',
                },
            });
        const a = await create(owner.id);
        const b = await create(foreign.id);
        await expect(
            bulkReclassifyExpenses(prisma, owner.id, { items: [{ id: a.id }, { id: b.id }], categoryId: category.id }),
        ).rejects.toThrow();
        expect((await prisma.expense.findUniqueOrThrow({ where: { id: a.id } })).categoryId).toBeNull();
        expect(await bulkReclassifyExpenses(prisma, owner.id, { items: [{ id: a.id }], categoryId: category.id })).toBe(
            1,
        );
        expect((await prisma.expense.findUniqueOrThrow({ where: { id: a.id } })).categoryId).toBe(category.id);
    });

    describe('with the month on screen', () => {
        async function seed(data: Partial<Prisma.ExpenseUncheckedCreateInput>) {
            const { id: userId } = await prisma.user.create({ data: { email: randomUUID() + '@example.test' } });
            users.push(userId);
            const category = (name: string) => prisma.category.create({ data: { userId, name } });
            const [before, after] = [await category('Antes'), await category('Depois')];
            const expense = await prisma.expense.create({
                data: {
                    userId,
                    description: 'Luz',
                    amountInCents: BigInt(16000),
                    paymentMethod: 'PIX',
                    type: 'FIXED',
                    date: new Date('2026-10-31T00:00:00Z'),
                    categoryId: before.id,
                    ...data,
                },
            });
            await prisma.expenseOccurrence.create({
                data: { userId, expenseId: expense.id, dueMonth: new Date('2026-12-01'), status: 'SETTLED' },
            });
            const move = (month: string, categoryId: string | null = after.id) =>
                bulkReclassifyExpenses(prisma, userId, {
                    items: [{ id: expense.id, from: { month, chargeMonth: month } }],
                    categoryId,
                });
            const months = async () =>
                (await getUserLedger(prisma, userId, new Date('2026-10-01'), 4)).map(({ expenses }) =>
                    expenses
                        .map((entry) => [
                            { [before.id]: 'Antes', [after.id]: 'Depois' }[entry.categoryId ?? ''] ?? null,
                            entry.status,
                            entry.dueDate.getUTCDate(),
                        ])
                        .flat()
                        .join(' '),
                );
            const count = () => prisma.expense.count({ where: { userId } });
            return { move, months, count, before };
        }

        it('changes a recurring expense from that month on, keeping its marks and day', async () => {
            const { move, months } = await seed({});
            await move('2026-12');
            expect(await months()).toEqual([
                'Antes PENDING 31',
                'Antes PENDING 30',
                'Depois SETTLED 31',
                'Depois PENDING 31',
            ]);
        });

        it('changes every month in its first month, and nothing for the same category', async () => {
            const { move, months, count, before } = await seed({});
            await move('2026-12', before.id);
            expect(await count()).toBe(1);
            await move('2026-10');
            expect(await count()).toBe(1);
            expect((await months()).every((month) => month.startsWith('Depois'))).toBe(true);
        });

        it('changes every installment of a purchase', async () => {
            const { move, months, count } = await seed({ type: 'VARIABLE', installments: 3 });
            await move('2026-12');
            expect(await count()).toBe(1);
            expect((await months()).slice(0, 3).every((month) => month.startsWith('Depois'))).toBe(true);
        });
    });
});
