import { describe, expect, it } from 'vitest';
import { isCrossSiteWrite } from './request-origin';

const check = (headers: Record<string, string>, method = 'POST') =>
    isCrossSiteWrite(method, new Headers({ host: 'app.example', ...headers }));

describe('isCrossSiteWrite', () => {
    it('accepts writes from the app itself', () => {
        expect(check({ 'sec-fetch-site': 'same-origin', origin: 'https://app.example' })).toBe(false);
        expect(check({ origin: 'https://app.example' })).toBe(false);
        expect(check({})).toBe(false);
    });

    it('rejects writes from any other site', () => {
        expect(check({ 'sec-fetch-site': 'cross-site' })).toBe(true);
        expect(check({ 'sec-fetch-site': 'same-site' })).toBe(true);
        expect(check({ origin: 'https://other.example' }, 'DELETE')).toBe(true);
        expect(check({ origin: 'null' })).toBe(true);
    });

    it('leaves reads alone', () => {
        expect(check({ 'sec-fetch-site': 'cross-site' }, 'GET')).toBe(false);
    });
});
