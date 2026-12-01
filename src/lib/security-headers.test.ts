import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, productionSecurityHeaders, securityHeaders } from './security-headers';

describe('HTTP security headers', () => {
    it('blocks MIME sniffing and cross-origin framing', () => {
        const headers = Object.fromEntries(securityHeaders.map(({ key, value }) => [key, value]));
        expect(headers['X-Content-Type-Options']).toBe('nosniff');
        expect(headers['X-Frame-Options']).toBe('DENY');
        expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
        expect(headers['Permissions-Policy']).toContain('camera=()');
    });

    it('adds HSTS only for production', () => {
        expect(productionSecurityHeaders(false)).toEqual([]);
        expect(productionSecurityHeaders(true).map(header => header.key)).toEqual(['Strict-Transport-Security']);
    });

    it('allows nonce scripts, the design-system fonts and Google sign-in', () => {
        const policy = contentSecurityPolicy('abc');
        expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
        expect(policy).toContain('font-src \'self\' https://fonts.gstatic.com');
        expect(policy).toContain('form-action \'self\' https://accounts.google.com');
        expect(policy).not.toContain("'unsafe-eval'");
    });
});
