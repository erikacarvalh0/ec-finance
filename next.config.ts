import type { NextConfig } from 'next';
import { productionSecurityHeaders, securityHeaders } from './src/lib/security-headers';

const nextConfig: NextConfig = {
    async headers() {
        return [{
            source: '/:path*',
            headers: [...securityHeaders, ...productionSecurityHeaders(process.env.NODE_ENV === 'production')],
        }];
    },
    async rewrites() {
        return {
            // Without a session cookie, "/" shows the landing page instead of the dashboard. This only picks the page:
            // the dashboard still checks the session itself. Over HTTPS, Auth.js adds the "__Secure-" prefix.
            beforeFiles: [
                {
                    source: '/',
                    missing: [
                        { type: 'cookie', key: 'authjs.session-token' },
                        { type: 'cookie', key: '__Secure-authjs.session-token' },
                    ],
                    destination: '/welcome',
                },
            ],
        };
    },
};

export default nextConfig;
