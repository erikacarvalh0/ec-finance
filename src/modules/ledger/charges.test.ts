import { describe, expect, it } from 'vitest';
import { addMonthsClamped, chargeAt, type ChargeSchedule } from './charges';

const d = (value: string) => new Date(value + 'T00:00:00.000Z');
const schedule = (overrides: Partial<ChargeSchedule> = {}): ChargeSchedule => ({
    amountInCents: BigInt(10000),
    installments: 1,
    type: 'VARIABLE',
    date: d('2026-01-31'),
    createdAt: d('2026-01-31'),
    ...overrides,
});
const amounts = (expense: ChargeSchedule, months: number) =>
    Array.from({ length: months }, (_, offset) => chargeAt(expense, offset)?.amountInCents ?? null);

describe('expense charges', () => {
    it('spreads installments without losing a cent, first installments taking the leftover', () => {
        expect(amounts(schedule({ amountInCents: BigInt(10001), installments: 3 }), 4)).toEqual([
            BigInt(3334),
            BigInt(3334),
            BigInt(3333),
            null,
        ]);
    });

    it('repeats a fixed expense until its end month, and a variable one never', () => {
        expect(amounts(schedule({ type: 'FIXED', endsOn: d('2026-03-15') }), 4)).toEqual([
            BigInt(10000),
            BigInt(10000),
            BigInt(10000),
            null,
        ]);
        expect(amounts(schedule(), 2)).toEqual([BigInt(10000), null]);
    });

    it('charges a fixed installment plan only for its installments', () => {
        expect(amounts(schedule({ type: 'FIXED', installments: 2, amountInCents: BigInt(200) }), 3)).toEqual([
            BigInt(100),
            BigInt(100),
            null,
        ]);
    });

    it('charges an imported fixed purchase once', () => {
        expect(amounts(schedule({ type: 'FIXED', source: 'IMPORTED' }), 2)).toEqual([BigInt(10000), null]);
    });

    it('falls back to the creation date and rejects negative offsets', () => {
        const undated = schedule({ date: null, createdAt: d('2026-05-10') });
        expect(chargeAt(undated, 0)?.scheduleMonth).toEqual(d('2026-05-01'));
        expect(chargeAt(undated, -1)).toBeNull();
    });

    it('clamps to the last day of shorter months, leap years included', () => {
        expect(addMonthsClamped(d('2026-01-31'), 1)).toEqual(d('2026-02-28'));
        expect(addMonthsClamped(d('2028-01-31'), 1)).toEqual(d('2028-02-29'));
        expect(addMonthsClamped(d('2026-01-31'), 2)).toEqual(d('2026-03-31'));
        expect(() => addMonthsClamped(d('2026-01-31'), 0.5)).toThrow();
    });
});
