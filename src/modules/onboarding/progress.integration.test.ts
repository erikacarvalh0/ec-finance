import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterAll, describe, expect, it } from 'vitest';
import { getOnboarding, recordOnboardingVisit } from './progress';

const prisma = new PrismaClient();
const done = (steps: Awaited<ReturnType<typeof getOnboarding>>) =>
    steps?.filter((step) => step.done).map((step) => step.id);

afterAll(async () => {
    await prisma.$disconnect();
});

describe('onboarding progress', () => {
    it('records the pages, reads the lists, and is deleted when every step is done', async () => {
        const user = await prisma.user.create({ data: { email: `onboarding-${randomUUID()}@example.com` } });

        expect(done(await getOnboarding(prisma, user.id))).toEqual([]);
        expect(done(await recordOnboardingVisit(prisma, user.id, '/settings'))).toEqual(['categories']);

        // The overview does not count before the other steps.
        expect(done(await recordOnboardingVisit(prisma, user.id, '/'))).toEqual(['categories']);

        expect(done(await recordOnboardingVisit(prisma, user.id, '/cards'))).toEqual(['categories', 'cards']);
        await prisma.income.create({
            data: {
                userId: user.id,
                description: 'Salário',
                amountInCents: BigInt(500000),
                type: 'OTHER',
                date: new Date(),
            },
        });
        await prisma.expense.create({
            data: {
                userId: user.id,
                description: 'Mercado',
                amountInCents: BigInt(10000),
                paymentMethod: 'PIX',
                type: 'VARIABLE',
                date: new Date(),
            },
        });
        expect(done(await getOnboarding(prisma, user.id))).toEqual(['categories', 'cards', 'incomes', 'expenses']);

        // Opened after the others, the overview finishes the checklist.
        expect(await recordOnboardingVisit(prisma, user.id, '/')).toBeNull();
        expect(await getOnboarding(prisma, user.id)).toBeNull();
        expect(await prisma.onboardingProgress.findUnique({ where: { userId: user.id } })).toBeNull();
        expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).onboardedAt).toBeInstanceOf(Date);

        // Done stays done, even with the lists emptied again.
        await prisma.expense.deleteMany({ where: { userId: user.id } });
        expect(await recordOnboardingVisit(prisma, user.id, '/settings')).toBeNull();

        await prisma.income.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
    });

    it('keeps one progress per user', async () => {
        const a = await prisma.user.create({ data: { email: `onboarding-${randomUUID()}@example.com` } });
        const b = await prisma.user.create({ data: { email: `onboarding-${randomUUID()}@example.com` } });

        await recordOnboardingVisit(prisma, a.id, '/cards');
        expect(done(await getOnboarding(prisma, b.id))).toEqual([]);

        await prisma.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    });
});
