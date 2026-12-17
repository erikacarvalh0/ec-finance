import { NextResponse, type NextRequest } from 'next/server';
import { isCrossSiteWrite } from '@/lib/request-origin';
import { contentSecurityPolicy, CSP_HEADER } from '@/lib/security-headers';

/**
 * APIs: refuses writes sent by other sites. Pages: sends the page CSP with a fresh nonce per request. Next reads the policy
 * from the request headers and puts the nonce on the inline scripts it
 * renders. Only in production: the dev server relies on eval.
 */
export function proxy(request: NextRequest) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
        return isCrossSiteWrite(request.method, request.headers)
            ? NextResponse.json({ error: 'Forbidden' }, { status: 403 })
            : NextResponse.next();
    }
    if (process.env.NODE_ENV !== 'production') return NextResponse.next();
    const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set(CSP_HEADER, policy);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set(CSP_HEADER, policy);
    return response;
}

export const config = {
    // Static files and prefetches need no nonce, and Auth.js checks the origin of its own routes.
    matcher: [
        '/api/((?!auth/).*)',
        {
            source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
            missing: [
                { type: 'header', key: 'next-router-prefetch' },
                { type: 'header', key: 'purpose', value: 'prefetch' },
            ],
        },
    ],
};
