const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Whether a request that changes data was sent by a page of another site. Browsers
 * say where a request comes from in Sec-Fetch-Site, the older ones only in Origin.
 * Clients that are not browsers send neither, and carry no one's cookies.
 */
export function isCrossSiteWrite(method: string, headers: Headers) {
    if (SAFE_METHODS.has(method.toUpperCase())) return false;
    const site = headers.get('sec-fetch-site');
    if (site) return site !== 'same-origin' && site !== 'none';
    const origin = headers.get('origin');
    if (!origin) return false;
    try {
        return new URL(origin).host !== headers.get('host');
    } catch {
        return true;
    }
}
