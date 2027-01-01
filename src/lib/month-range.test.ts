import { describe, expect, it } from 'vitest';
import { monthInRange, monthsToAverage, parseMonthRange, rangeError, rangeLength } from './month-range';

const now = new Date('2026-12-15T12:00:00Z');
const range = (query: Parameters<typeof parseMonthRange>[0]) => {
    const { from, to } = parseMonthRange(query, now);
    return `${from} ${to}`;
};

describe('parseMonthRange', () => {
    it.each([
        [{}, '2026-12 2026-12'],
        [{ month: '2026-10' }, '2026-10 2026-10'],
        [{ period: 'year' }, '2026-01 2026-12'],
        [{ period: '12m' }, '2026-01 2026-12'],
        [{ period: '5y' }, '2022-01 2026-12'],
        [{ period: 'custom', from: '2026-06', to: '2027-02' }, '2026-06 2027-02'],
        // Anything invalid is a single month.
        [{ period: 'custom', from: '2026-08', to: '2026-06' }, '2026-12 2026-12'],
        [{ period: 'custom', from: '2020-01', to: '2026-06', month: '2026-03' }, '2026-03 2026-03'],
        [{ period: 'always' }, '2026-12 2026-12'],
    ])('reads %o as %s', (query, expected) => expect(range(query)).toBe(expected));

    it('counts 12 months back from the current one', () => {
        const { from, to } = parseMonthRange({ period: '12m' }, new Date('2027-03-10T12:00:00Z'));
        expect([from, to]).toEqual(['2026-04', '2027-03']);
    });
});

it('accepts up to 5 years, in order', () => {
    expect(rangeLength({ from: '2022-01', to: '2026-12' })).toBe(60);
    expect(rangeError('2022-01', '2026-12')).toBeNull();
    expect(rangeError('2021-12', '2026-12')).toMatch(/no máximo 5 anos/);
    expect(rangeError('2026-08', '2026-06')).toMatch(/antes do final/);
    expect(rangeError('', '2026-06')).toMatch(/Escolha/);
});

it('starts new records in the current month when it is on screen', () => {
    const at = (from: string, to: string) => monthInRange({ option: 'custom', from, to }, now);
    expect([at('2026-01', '2027-06'), at('2025-01', '2025-06'), at('2027-02', '2027-06')]).toEqual([
        '2026-12',
        '2025-06',
        '2027-02',
    ]);
});

it('averages from the first month found, without empty future months', () => {
    const average = (from: string, to: string, found: string[]) =>
        monthsToAverage({ option: 'custom', from, to }, found, now);
    expect(average('2022-01', '2026-12', ['2026-09', '2026-10'])).toEqual({ from: '2026-09', count: 4 });
    expect(average('2026-01', '2027-06', ['2026-11'])).toEqual({ from: '2026-11', count: 2 });
    expect(average('2026-01', '2027-06', ['2026-11', '2027-02'])).toEqual({ from: '2026-11', count: 4 });
    expect(average('2026-01', '2026-06', [])).toBeNull();
});
