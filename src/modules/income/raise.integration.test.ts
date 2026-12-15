import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createIncome } from '@/modules/finance/service';
import { changeOwnedIncomeFrom } from '@/modules/finance/edit-record';
import { getUserCashflowForecast } from '@/modules/forecast/repository';
import { endOwnedRecurrence } from '@/modules/finance/end-recurrence';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Income raise requires ec_finance_test.');
}
const prisma = new PrismaClient();
const id = randomUUID();

describe('PostgreSQL recurring income change from a date', () => {
    let ownerId = '';
    let otherId = '';
    beforeAll(async () => {
        ownerId = (await prisma.user.create({ data: { email: `raise-${id}@example.test` } })).id;
        otherId = (await prisma.user.create({ data: { email: `raise-other-${id}@example.test` } })).id;
    });
    afterAll(async () => {
        await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
        await prisma.$disconnect();
    });

    const input = {
        type: 'RECURRING' as const,
        amountInCents: '500000',
        responsible: 'Empresa',
        description: 'Salário CLT',
        date: '2027-01-05',
    };

    it('keeps the months before the raise and moves later marks to the new income', async () => {
        const income = await createIncome(prisma, ownerId, input);
        await prisma.incomeOccurrence.createMany({
            data: [
                { userId: ownerId, incomeId: income.id, dueMonth: new Date('2027-02-01'), status: 'SETTLED' },
                { userId: ownerId, incomeId: income.id, dueMonth: new Date('2027-03-01'), status: 'SETTLED' },
            ],
        });
        const raise = { ...input, amountInCents: '600000' };

        await expect(changeOwnedIncomeFrom(prisma, otherId, income.id, raise, '2027-03-10')).rejects.toThrow(
            'Record not found',
        );
        const { createdId } = await changeOwnedIncomeFrom(prisma, ownerId, income.id, raise, '2027-03-10');

        const months = await getUserCashflowForecast(prisma, ownerId, new Date('2027-01-01T00:00:00Z'), 4);
        expect(months.map((month) => month.incomeTotalInCents)).toEqual([
            BigInt(500000),
            BigInt(500000),
            BigInt(600000),
            BigInt(600000),
        ]);
        const original = await prisma.income.findUniqueOrThrow({ where: { id: income.id } });
        expect(original.amountInCents).toBe(BigInt(500000));
        expect(original.endsOn?.toISOString().slice(0, 10)).toBe('2027-02-28');
        const created = await prisma.income.findUniqueOrThrow({ where: { id: createdId! } });
        expect(created).toMatchObject({ type: 'RECURRING', amountInCents: BigInt(600000), responsible: 'Empresa' });
        expect(created.date?.toISOString().slice(0, 10)).toBe('2027-03-10');
        const marks = await prisma.incomeOccurrence.findMany({
            where: { userId: ownerId },
            orderBy: { dueMonth: 'asc' },
        });
        expect(marks.map((mark) => mark.incomeId)).toEqual([income.id, createdId]);
    });

    it('edits the whole income when the change starts in its first month', async () => {
        const income = await createIncome(prisma, ownerId, { ...input, description: 'Aluguel' });
        const { createdId } = await changeOwnedIncomeFrom(
            prisma,
            ownerId,
            income.id,
            { ...input, description: 'Aluguel', amountInCents: '510000' },
            '2027-01-20',
        );
        expect(createdId).toBeNull();
        expect((await prisma.income.findUniqueOrThrow({ where: { id: income.id } })).amountInCents).toBe(
            BigInt(510000),
        );
    });

    it('refuses a change after the recurrence ended', async () => {
        const income = await createIncome(prisma, ownerId, { ...input, description: 'Bico' });
        await prisma.income.update({ where: { id: income.id }, data: { endsOn: new Date('2027-02-28') } });
        await expect(
            changeOwnedIncomeFrom(
                prisma,
                ownerId,
                income.id,
                { ...input, description: 'Bico', amountInCents: '1000' },
                '2027-04-01',
            ),
        ).rejects.toThrow('The recurrence ends before the change date');
    });

    it('raises a salary (a recurring income) from a date, keeping its category; it can end too', async () => {
        // Its own user: the incomes above repeat into these months.
        const userId = (await prisma.user.create({ data: { email: `raise-salary-${id}@example.test` } })).id;
        const category = await prisma.category.findFirstOrThrow({
            where: { userId, type: 'INCOME', name: 'Salário' },
        });
        const salary = await createIncome(prisma, userId, {
            type: 'RECURRING',
            categoryId: category.id,
            amountInCents: '400000',
            description: 'Salário',
            date: '2028-01-05',
        });
        const { createdId } = await changeOwnedIncomeFrom(
            prisma,
            userId,
            salary.id,
            { type: 'RECURRING', amountInCents: '450000', date: '2028-01-05', description: 'Salário' },
            '2028-03-01',
        );
        const created = await prisma.income.findUniqueOrThrow({ where: { id: createdId! } });
        expect(created).toMatchObject({
            type: 'RECURRING',
            amountInCents: BigInt(450000),
            categoryId: category.id,
            description: 'Salário',
            responsible: null,
        });
        await endOwnedRecurrence(prisma, userId, 'income', createdId!, '2028-04-30');
        const months = await getUserCashflowForecast(prisma, userId, new Date('2028-01-01T00:00:00Z'), 5);
        expect(months.map((month) => month.incomeTotalInCents)).toEqual([
            BigInt(400000),
            BigInt(400000),
            BigInt(450000),
            BigInt(450000),
            BigInt(0),
        ]);
        await prisma.user.delete({ where: { id: userId } });
    });
});
