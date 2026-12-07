import { NextResponse, type NextRequest } from 'next/server';
import { contentSecurityPolicy, CSP_HEADER } from '@/lib/security-headers';

/**
 * Sends the page CSP with a fresh nonce per request. Next reads the policy
 * from the request headers and puts the nonce on the inline scripts it
 * renders. Only in production: the dev server relies on eval.
 */
export function proxy(request: NextRequest) {
    if (process.env.NODE_ENV !== 'production') return NextResponse.next();
    const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(CSP_HEADER, policy);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set(CSP_HEADER, policy);
    return response;
}

export const config = {
    // Pages only: APIs return JSON, and static files and prefetches need no nonce.
    matcher: [
        {
            source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
    ],
};
