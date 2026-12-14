/**
 * First steps of a new account. Categories, cards and the overview count once
 * their page is opened (registering there is optional); incomes and expenses
 * count once their list has an item. The overview counts only when opened
 * after the other four are done: it is where the month's balance is followed.
 */
export const onboardingSteps = [
    { id: 'categories', label: 'Cadastrar categorias', href: '/settings#categories-title' },
    { id: 'cards', label: 'Cadastrar cartão', href: '/cards' },
    { id: 'incomes', label: 'Cadastrar entradas', href: '/incomes' },
    { id: 'expenses', label: 'Cadastrar despesas', href: '/expenses' },
    { id: 'overview', label: 'Acompanhar seu saldo', href: '/' },
] as const;

export type OnboardingStepId = (typeof onboardingSteps)[number]['id'];
export type OnboardingStep = { id: OnboardingStepId; label: string; href: string; done: boolean };

/** What is known about a user: which pages were opened, and whether the lists have items. */
export type OnboardingFacts = {
    categoriesSeen: boolean;
    cardsSeen: boolean;
    overviewSeen: boolean;
    hasIncome: boolean;
    hasExpense: boolean;
};

/** The page a visit to `pathname` completes, if any. */
export function visitedPage(pathname: string): 'categories' | 'cards' | 'overview' | null {
    if (pathname === '/') return 'overview';
    if (pathname === '/settings' || pathname.startsWith('/settings/')) return 'categories';
    if (pathname === '/cards' || pathname.startsWith('/cards/')) return 'cards';
    return null;
}

export function buildOnboardingSteps(facts: OnboardingFacts): OnboardingStep[] {
    const done: Record<OnboardingStepId, boolean> = {
        categories: facts.categoriesSeen,
        cards: facts.cardsSeen,
        incomes: facts.hasIncome,
        expenses: facts.hasExpense,
        overview: facts.overviewSeen,
    };
    return onboardingSteps.map((step) => ({ ...step, done: done[step.id] }));
}

/** Steps 1 to 4 are done, so opening the overview now completes the last one. */
export function readyForOverview(facts: OnboardingFacts) {
    return facts.categoriesSeen && facts.cardsSeen && facts.hasIncome && facts.hasExpense;
}
