import { describe, expect, it } from 'vitest';
import { fundGoalsFromInvestments, type LinkedInvestment } from './linked';

const inv = (id: string, balance: number | null, archived = false): LinkedInvestment => ({
    id,
    name: id.toUpperCase(),
    archived,
    balanceInCents: balance === null ? null : BigInt(balance),
});

describe('fundGoalsFromInvestments', () => {
    it('adds up the balances of a goal’s investments', () => {
        const funding = fundGoalsFromInvestments(
            [
                { goalId: 'trip', investmentId: 'cdb' },
                { goalId: 'trip', investmentId: 'lci' },
            ],
            [inv('cdb', 100000), inv('lci', 50000)],
        );
        expect(funding.get('trip')?.savedInCents).toBe(BigInt(150000));
        expect(funding.get('trip')?.shares.map((share) => share.goalCount)).toEqual([1, 1]);
    });

    it('splits an investment equally between its goals, extra cents to the first links', () => {
        const funding = fundGoalsFromInvestments(
            [
                { goalId: 'a', investmentId: 'cdb' },
                { goalId: 'b', investmentId: 'cdb' },
                { goalId: 'c', investmentId: 'cdb' },
            ],
            [inv('cdb', 1000)],
        );
        expect(['a', 'b', 'c'].map((goal) => funding.get(goal)?.savedInCents)).toEqual([
            BigInt(334),
            BigInt(333),
            BigInt(333),
        ]);
        expect(funding.get('b')?.shares[0]).toMatchObject({ goalCount: 3, balanceInCents: BigInt(1000) });
    });

    it('counts archived investments and those without a balance as zero', () => {
        const funding = fundGoalsFromInvestments(
            [
                { goalId: 'a', investmentId: 'old' },
                { goalId: 'a', investmentId: 'new' },
            ],
            [inv('old', 5000, true), inv('new', null)],
        );
        expect(funding.get('a')?.savedInCents).toBe(BigInt(0));
        expect(funding.get('a')?.shares).toHaveLength(2);
    });

    it('ignores links to unknown investments and leaves unlinked goals out', () => {
        const funding = fundGoalsFromInvestments([{ goalId: 'a', investmentId: 'gone' }], [inv('cdb', 10)]);
        expect(funding.size).toBe(0);
    });
});
