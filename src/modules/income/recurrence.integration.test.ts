import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { getPagedIncomeHistory } from './paged-history';
import { getIncomeOverview } from './overview';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { summarizeLedgerIndicators } from '@/modules/reports/financial-indicators';
import { getUserLedger } from '@/modules/ledger/repository';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Income recurrence integration tests require ec_finance_test.');
}

const prisma = new PrismaClient();
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

// EN-03: a salary registered in October shows in December's table, so it must count in December's totals too.
describe('PostgreSQL repeating incomes across months', () => {
    let userId = '';
    const now = new Date('2026-12-13T12:00:00Z');

    beforeAll(async () => {
        userId = (await prisma.user.create({ data: { email: `income-recurrence-${randomUUID()}@example.test` } })).id;
        await prisma.income.createMany({
            data: [
                {
                    userId,
                    type: 'RECURRING',
                    amountInCents: BigInt(500000),
                    description: 'Salário',
                    date: day('2026-10-05'),
                },
                {
                    userId,
                    type: 'RECURRING',
                    amountInCents: BigInt(30000),
                    description: 'Aluguel recebido',
                    date: day('2026-09-10'),
                    endsOn: day('2026-11-30'),
                },
                { userId, type: 'OTHER', amountInCents: BigInt(7000), description: 'Venda', date: day('2026-10-20') },
                {
                    userId,
                    type: 'OTHER',
                    amountInCents: BigInt(2000),
                    description: 'Reembolso',
                    date: day('2026-12-02'),
                },
            ],
        });
    });

    afterAll(async () => {
        if (userId) await prisma.user.delete({ where: { id: userId } });
        await prisma.$disconnect();
    });

    it('lists the salary in later months, and an ended recurrence only until it ends', async () => {
        const december = await getPagedIncomeHistory(prisma, userId, { archived: false, month: '2026-12' });
        expect(december.incomes.map((income) => income.description).sort()).toEqual(['Reembolso', 'Salário']);
        const november = await getPagedIncomeHistory(prisma, userId, { archived: false, month: '2026-11' });
        expect(november.incomes.map((income) => income.description).sort()).toEqual(['Aluguel recebido', 'Salário']);
        const september = await getPagedIncomeHistory(prisma, userId, { archived: false, month: '2026-09' });
        expect(september.incomes.map((income) => income.description)).toEqual(['Aluguel recebido']);
    });

    it('counts the same incomes in the totals, the charts, the report and the indicators', async () => {
        const { summary, charts } = await getIncomeOverview(prisma, userId, now);
        expect(summary.total).toBe(BigInt(502000));
        expect(summary.count).toBe(2);

        // Jul..Dec: 0, 0, 30000 (Sep), 537000 (Oct), 530000 (Nov), 502000 (Dec).
        expect(charts.months.map((month) => Number(month.cents))).toEqual([0, 0, 30000, 537000, 530000, 502000]);
        expect(charts.types.map((type) => Number(type.cents))).toEqual([500000, 2000]);

        const report = await getUserMonthlyCashflowReport(prisma, userId, day('2026-09-01'), 4);
        expect(report.map((month) => Number(month.incomeInCents))).toEqual([30000, 537000, 530000, 502000]);

        const [december] = await getUserLedger(prisma, userId, day('2026-12-01'), 1);
        const indicators = summarizeLedgerIndicators(december, []);
        expect(indicators.income?.total).toBe(502000);
    });

    it('counts a received income with the amount actually received, everywhere', async () => {
        const salary = await prisma.income.findFirstOrThrow({ where: { userId, description: 'Salário' } });
        await prisma.incomeOccurrence.create({
            data: {
                userId,
                incomeId: salary.id,
                dueMonth: day('2026-12-01'),
                status: 'SETTLED',
                actualAmountInCents: BigInt(480000),
            },
        });
        const { summary, charts } = await getIncomeOverview(prisma, userId, now);
        expect(summary.total).toBe(BigInt(482000));
        expect(charts.types.map((type) => Number(type.cents))).toEqual([480000, 2000]);
        const [december] = await getUserMonthlyCashflowReport(prisma, userId, day('2026-12-01'), 1);
        expect(december.incomeInCents).toBe(summary.total);
    });
});
