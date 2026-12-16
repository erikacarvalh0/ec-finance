import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createGoalWithInvestments, loadGoalFunding, setGoalInvestments } from './investments';
import { recordGoalMovement } from './movements';

if (!(process.env.DATABASE_URL ?? '').includes('ec_finance_test')) {
    throw new Error('Goal investments integration requires ec_finance_test.');
}

const prisma = new PrismaClient();
const runId = randomUUID();
const day = (value: string) => new Date(value + 'T00:00:00Z');

describe('goals funded by investments', () => {
    let ownerId = '';
    let otherId = '';
    let trip = '';
    let house = '';
    let cdb = '';
    let archived = '';
    let theirs = '';

    beforeAll(async () => {
        const owner = await prisma.user.create({ data: { email: `goal-inv-owner-${runId}@example.test` } });
        const other = await prisma.user.create({ data: { email: `goal-inv-other-${runId}@example.test` } });
        ownerId = owner.id;
        otherId = other.id;
        const goal = (name: string) =>
            prisma.financialGoal.create({
                data: { userId: ownerId, name, targetInCents: BigInt(1000000), savedInCents: BigInt(7000) },
            });
        trip = (await goal('Viagem')).id;
        house = (await goal('Casa')).id;
        const investment = await prisma.investment.create({ data: { userId: ownerId, name: 'CDB' } });
        cdb = investment.id;
        await prisma.investmentSnapshot.createMany({
            data: [
                { investmentId: cdb, userId: ownerId, amountInCents: BigInt(50000), recordedAt: day('2026-10-01') },
                { investmentId: cdb, userId: ownerId, amountInCents: BigInt(100001), recordedAt: day('2026-12-01') },
            ],
        });
        archived = (
            await prisma.investment.create({ data: { userId: ownerId, name: 'Antigo', archivedAt: new Date() } })
        ).id;
        theirs = (await prisma.investment.create({ data: { userId: otherId, name: 'Deles' } })).id;
    });

    afterAll(async () => {
        await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId].filter(Boolean) } } });
        await prisma.$disconnect();
    });

    it('follows the latest balance and splits an investment between its goals', async () => {
        await setGoalInvestments(prisma, ownerId, trip, [cdb]);
        let { funding } = await loadGoalFunding(prisma, ownerId);
        expect(funding.get(trip)?.savedInCents).toBe(BigInt(100001));
        expect(funding.has(house)).toBe(false);

        await setGoalInvestments(prisma, ownerId, house, [cdb]);
        ({ funding } = await loadGoalFunding(prisma, ownerId));
        // The goal linked first takes the odd cent.
        expect(funding.get(trip)?.savedInCents).toBe(BigInt(50001));
        expect(funding.get(house)?.savedInCents).toBe(BigInt(50000));
    });

    it('refuses movements by hand on a linked goal, and allows them once unlinked', async () => {
        await expect(
            recordGoalMovement(prisma, ownerId, trip, { type: 'DEPOSIT', amountInCents: '100' }),
        ).rejects.toThrow('funded by investments');
        await setGoalInvestments(prisma, ownerId, trip, []);
        await recordGoalMovement(prisma, ownerId, trip, { type: 'DEPOSIT', amountInCents: '100' });
        const goal = await prisma.financialGoal.findUniqueOrThrow({ where: { id: trip } });
        expect(goal.savedInCents).toBe(BigInt(7100));
        const { funding } = await loadGoalFunding(prisma, ownerId);
        expect(funding.get(house)?.savedInCents).toBe(BigInt(100001));
    });

    it("refuses another user's investments, archived ones and another user's goal", async () => {
        await expect(setGoalInvestments(prisma, ownerId, trip, [theirs])).rejects.toThrow('Invalid goal investments');
        await expect(setGoalInvestments(prisma, ownerId, trip, [archived])).rejects.toThrow('Invalid goal investments');
        await expect(setGoalInvestments(prisma, otherId, trip, [])).rejects.toThrow('Goal not found');
        expect(await prisma.financialGoalInvestment.count({ where: { goalId: trip } })).toBe(0);
        const { funding, options } = await loadGoalFunding(prisma, otherId);
        expect(funding.size).toBe(0);
        expect(options.map((option) => option.id)).toEqual([theirs]);
    });

    it('creates a goal with its investments, or no goal at all', async () => {
        const input = { name: 'Carro', targetInCents: '500000', savedInCents: '0' };
        for (const refused of [theirs, archived])
            await expect(createGoalWithInvestments(prisma, ownerId, input, [refused])).rejects.toThrow(
                'Invalid goal investments',
            );
        expect(await prisma.financialGoal.count({ where: { userId: ownerId, name: 'Carro' } })).toBe(0);

        // The CDB already funds the house: the new goal gets half of it.
        const goal = await createGoalWithInvestments(prisma, ownerId, input, [cdb]);
        expect('funding' in goal && goal.funding?.savedInCents).toBe(BigInt(50000));
        await prisma.financialGoal.delete({ where: { id: goal.id } });

        const manual = await createGoalWithInvestments(prisma, ownerId, { ...input, savedInCents: '300' }, []);
        expect(manual.savedInCents).toBe(BigInt(300));
        expect('funding' in manual).toBe(false);
    });

    it('rejects a link across users at the database level', async () => {
        await expect(
            prisma.financialGoalInvestment.create({ data: { goalId: trip, investmentId: theirs, userId: ownerId } }),
        ).rejects.toThrow();
    });
});
