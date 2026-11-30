import type { Metadata } from 'next';
import { preconnect } from 'react-dom';
import '@erikacarvalho/react/tokens.css';
import './globals.css';
// Complete ECDS stylesheet (globals + every component). The DS no longer
// injects CSS from JS, so it must load here: as a static <link> it styles the
// server-rendered HTML on first paint. Kept after globals.css to preserve the
// cascade the runtime injection used to produce.
import '@erikacarvalho/react/styles.css';

export const metadata: Metadata = {
    title: 'EC Finance',
    description: 'Gestão de finanças',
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
            <body>{children}</body>
        </html>
    );
}
