import type { Metadata } from 'next';
import { preconnect } from 'react-dom';
import { randomUUID } from 'node:crypto';
import { LiveListProvider } from '@/components/live-list';
import { ServerRenderStamp } from '@/components/server-render/stamp';
import '@erikacarvalho/design-system/tokens.css';
import './globals.css';
// Complete ECDS stylesheet (globals + every component). The DS no longer
// injects CSS from JS, so it must load here: as a static <link> it styles the
// server-rendered HTML on first paint. Kept after globals.css to preserve the
// cascade the runtime injection used to produce.
import '@erikacarvalho/design-system/styles.css';
// Readable button and link states over the library's defaults (must stay after it).
import './accessible-states.css';

export const metadata: Metadata = {
    title: 'Finance',
    description: 'Gestão de finanças',
    // For shared links. A page that sets its own `openGraph` loses these and opengraph-image.png; titles and
    // descriptions already come from each page.
    openGraph: { siteName: 'Finance', locale: 'pt_BR' },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    // ECDS fonts are served by Google Fonts and only discovered after the
    // stylesheet is parsed; opening the connection early saves the DNS/TLS
    // round trip. Font requests are CORS, hence crossOrigin.
    preconnect('https://fonts.gstatic.com', { crossOrigin: 'anonymous' });

    return (
        <html lang="pt-BR">
            {/* New id on every server render: see components/server-render/watchdog.ts. */}
            <body>
                <ServerRenderStamp stamp={randomUUID()} />
                <LiveListProvider>{children}</LiveListProvider>
            </body>
        </html>
    );
}
