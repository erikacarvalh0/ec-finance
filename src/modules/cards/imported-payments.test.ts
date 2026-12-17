import { describe, expect, it } from 'vitest';
import { matchPayments } from './imported-payments';

const payment = (amount: number, id = `nubank-payment:2026-11-10:${amount}`) => ({
    id,
    paidAt: '2026-11-10',
    amountInCents: BigInt(amount),
});
const invoice = (total: number) => ({ hasLines: true, totalInCents: BigInt(total) });
const recorded = (amount: number, idempotencyKey = 'by-hand-key') => ({
    idempotencyKey,
    amountInCents: BigInt(amount),
});

describe('matchPayments', () => {
    it('settles the invoice when the amount is what it has left', () => {
        expect(matchPayments([payment(9000)], invoice(9000), [])).toMatchObject({ status: 'SETTLES' });
        expect(matchPayments([payment(5000)], invoice(9000), [recorded(4000)])).toMatchObject({
            status: 'SETTLES',
            balanceInCents: BigInt(5000),
        });
    });

    it('adds up several payments, unless one alone settles it', () => {
        expect(matchPayments([payment(4000), payment(5000)], invoice(9000), []).payments).toHaveLength(2);
        // The other one is an early payment of the invoice being imported.
        expect(matchPayments([payment(1000), payment(9000)], invoice(9000), [])).toMatchObject({
            status: 'SETTLES',
            payments: [{ amountInCents: BigInt(9000) }],
        });
    });

    it('tells a partial payment from one larger than the invoice', () => {
        expect(matchPayments([payment(4000)], invoice(9000), []).status).toBe('PARTIAL');
        expect(matchPayments([payment(9500)], invoice(9000), []).status).toBe('EXCEEDS');
    });

    it('does not offer a payment already recorded, by an import or by hand', () => {
        const line = payment(4000);
        expect(matchPayments([line], invoice(9000), [recorded(4000, line.id)]).status).toBe('RECORDED');
        expect(matchPayments([line], invoice(9000), [recorded(4000)]).status).toBe('RECORDED');
        expect(matchPayments([line], invoice(9000), [recorded(9000)]).status).toBe('RECORDED');
    });

    it('keeps the second of two identical payments when only the first is recorded', () => {
        const [first, second] = [payment(4500, 'nubank-payment:a'), payment(4500, 'nubank-payment:a#2')];
        expect(matchPayments([first, second], invoice(9000), [recorded(4500, second.id)])).toMatchObject({
            status: 'SETTLES',
            payments: [{ id: first.id }],
        });
    });

    it('says when the previous invoice has no charges', () => {
        expect(matchPayments([payment(9000)], { hasLines: false, totalInCents: BigInt(0) }, [])).toMatchObject({
            status: 'NO_INVOICE',
            payments: [{ amountInCents: BigInt(9000) }],
        });
    });
});
