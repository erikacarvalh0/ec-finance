import type { PrismaClient } from '@prisma/client';
import {
    buildOnboardingSteps,
    readyForOverview,
    visitedPage,
    type OnboardingFacts,
    type OnboardingStep,
} from './steps';

type Database = Pick<PrismaClient, 'user' | 'onboardingProgress' | 'income' | 'expense' | '$transaction'>;

/** The checklist to show, or null once the user is done with it. */
export async function getOnboarding(db: Database, userId: string): Promise<OnboardingStep[] | null> {
    const facts = await readFacts(db, userId);
    return facts && buildOnboardingSteps(facts);
}

/**
 * Records that the user opened `pathname` and returns the checklist after it.
 * When this completes the last step, the progress is deleted, the user is
 * marked as onboarded, and null comes back: the checklist is gone for good.
 */
export async function recordOnboardingVisit(
    db: Database,
    userId: string,
    pathname: string,
    now = new Date(),
): Promise<OnboardingStep[] | null> {
    const facts = await readFacts(db, userId);
    if (!facts) return null;

    const page = visitedPage(pathname);
    const opens: Partial<Record<'categoriesSeenAt' | 'cardsSeenAt' | 'overviewSeenAt', Date>> = {};
    if (page === 'categories' && !facts.categoriesSeen) opens.categoriesSeenAt = now;
    if (page === 'cards' && !facts.cardsSeen) opens.cardsSeenAt = now;
    // The overview only counts after the other steps.
    if (page === 'overview' && !facts.overviewSeen && readyForOverview(facts)) opens.overviewSeenAt = now;

    if (Object.keys(opens).length === 0) return buildOnboardingSteps(facts);

    const next: OnboardingFacts = {
        ...facts,
        categoriesSeen: facts.categoriesSeen || Boolean(opens.categoriesSeenAt),
        cardsSeen: facts.cardsSeen || Boolean(opens.cardsSeenAt),
        overviewSeen: facts.overviewSeen || Boolean(opens.overviewSeenAt),
    };

    if (next.overviewSeen) {
        await db.$transaction([
            db.user.update({ where: { id: userId }, data: { onboardedAt: now } }),
            db.onboardingProgress.deleteMany({ where: { userId } }),
        ]);
        return null;
    }

    await db.onboardingProgress.upsert({
        where: { userId },
        create: { userId, ...opens },
        update: opens,
    });
    return buildOnboardingSteps(next);
}

async function readFacts(db: Database, userId: string): Promise<OnboardingFacts | null> {
    if (!userId.trim()) throw new Error('Authenticated user is required');
    const user = await db.user.findUnique({
        where: { id: userId },
        select: {
            onboardedAt: true,
            onboarding: { select: { categoriesSeenAt: true, cardsSeenAt: true, overviewSeenAt: true } },
        },
    });
    if (!user || user.onboardedAt) return null;

    const [income, expense] = await Promise.all([
        db.income.findFirst({ where: { userId, archivedAt: null }, select: { id: true } }),
        db.expense.findFirst({ where: { userId, archivedAt: null }, select: { id: true } }),
    ]);
    return {
        categoriesSeen: Boolean(user.onboarding?.categoriesSeenAt),
        cardsSeen: Boolean(user.onboarding?.cardsSeenAt),
        overviewSeen: Boolean(user.onboarding?.overviewSeenAt),
        hasIncome: Boolean(income),
        hasExpense: Boolean(expense),
    };
}
