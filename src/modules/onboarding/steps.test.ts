import { describe, expect, it } from 'vitest';
import { buildOnboardingSteps, readyForOverview, visitedPage, type OnboardingFacts } from './steps';

const none: OnboardingFacts = {
    categoriesSeen: false,
    cardsSeen: false,
    overviewSeen: false,
    hasIncome: false,
    hasExpense: false,
};

describe('onboarding steps', () => {
    it('lists the five steps in order, with their links', () => {
        expect(buildOnboardingSteps(none).map((step) => [step.label, step.href, step.done])).toEqual([
            ['Cadastrar categorias', '/settings#categories-title', false],
            ['Cadastrar cartão', '/cards', false],
            ['Cadastrar entradas', '/incomes', false],
            ['Cadastrar despesas', '/expenses', false],
            ['Acompanhar seu saldo', '/', false],
        ]);
    });

    it('marks incomes and expenses done from their lists, and the rest from the pages opened', () => {
        const steps = buildOnboardingSteps({ ...none, cardsSeen: true, hasExpense: true });
        expect(steps.filter((step) => step.done).map((step) => step.id)).toEqual(['cards', 'expenses']);
    });

    it('maps a visit to the page it completes', () => {
        expect(visitedPage('/')).toBe('overview');
        expect(visitedPage('/settings')).toBe('categories');
        expect(visitedPage('/cards')).toBe('cards');
        expect(visitedPage('/cards/c1/invoices/2026-11')).toBe('cards');
        expect(visitedPage('/expenses')).toBeNull();
        expect(visitedPage('/cardsx')).toBeNull();
    });

    it('lets the overview count only after the other four steps', () => {
        const four = { ...none, categoriesSeen: true, cardsSeen: true, hasIncome: true, hasExpense: true };
        expect(readyForOverview(four)).toBe(true);
        expect(readyForOverview({ ...four, hasIncome: false })).toBe(false);
    });
});
