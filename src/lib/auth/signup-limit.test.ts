import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowSignup, clientNetwork } from './signup-limit';

afterEach(() => vi.restoreAllMocks());

describe('clientNetwork', () => {
    const network = (headers: Record<string, string>) => clientNetwork(new Headers(headers));

    it('reads the address set by the platform', () => {
        expect(network({ 'x-real-ip': '203.0.113.7' })).toBe('203.0.113.7');
        expect(network({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })).toBe('203.0.113.7');
        expect(network({ 'x-real-ip': '::ffff:203.0.113.7' })).toBe('203.0.113.7');
        expect(network({})).toBeNull();
    });

    it('treats the IPv6 addresses of one connection as one', () => {
        const expected = '2001:db8:0:1';
        expect(network({ 'x-real-ip': '2001:db8:0:1:aaaa:bbbb:cccc:dddd' })).toBe(expected);
        expect(network({ 'x-real-ip': '2001:0DB8:0000:0001::5' })).toBe(expected);
        expect(network({ 'x-real-ip': '2001:db8:0:2::5' })).not.toBe(expected);
        expect(network({ 'x-real-ip': '2001:db8::5' })).toBe('2001:db8:0:0');
    });
});

describe('allowSignup', () => {
    it('lets the sign-up through without an address or when counting fails', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const db = { signupCount: { deleteMany: vi.fn().mockRejectedValue(new Error('table missing')) } } as never;
        await expect(allowSignup(db, null, 'secret')).resolves.toBe(true);
        expect(log).not.toHaveBeenCalled();
        await expect(allowSignup(db, '203.0.113.7', 'secret')).resolves.toBe(true);
        expect(log.mock.calls[0][0]).not.toContain('203.0.113.7');
    });
});
