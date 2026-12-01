/**
 * Baseline headers for every route, including private financial pages and APIs.
 * The CSP is sent by src/middleware.ts, because Next needs a per-request nonce
 * on its own inline scripts.
 */
export const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
] as const;

export function productionSecurityHeaders(production: boolean) {
    return production ? [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
    ] : [];
}

/**
 * Content Security Policy for pages. Still report-only: browsers log what it
 * would block but block nothing, so it can be enforced once reports are clean.
 *
 * - script-src: Next's inline scripts carry `nonce`; 'strict-dynamic' lets
 *   them load the app's chunks.
 * - style-src 'unsafe-inline': React `style` attributes (charts, legends).
 * - font-src: the design system's fonts are served by Google Fonts.
 * - form-action: Google sign-in posts to accounts.google.com.
 */
export function contentSecurityPolicy(nonce: string) {
    return [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
        "form-action 'self' https://accounts.google.com",
    ].join('; ');
}

export const CSP_HEADER = 'Content-Security-Policy-Report-Only';
