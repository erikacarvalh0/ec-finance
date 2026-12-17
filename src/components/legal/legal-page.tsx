import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card } from '@/components/ecds-v1/compat';
import styles from './legal.module.css';

/** Public text page (privacy, terms): one readable column, with the way back to the app. */
export function LegalPage({ title, updatedOn, children }: { title: string; updatedOn: string; children: ReactNode }) {
    return (
        <main className={styles.page}>
            <Card className={styles.card} padding="lg">
                <p className="eyebrow">EC FINANCE</p>
                <h1>{title}</h1>
                <p>Atualizado em {updatedOn}.</p>
                {children}
                <p className={styles.back}>
                    <Link href="/">Voltar para o EC Finance</Link>
                </p>
            </Card>
        </main>
    );
}

/** How to reach whoever runs the app. The address comes from CONTACT_EMAIL, so it is not in the repository. */
export function ContactLine() {
    const email = process.env.CONTACT_EMAIL?.trim();
    if (!email) return null;
    return (
        <p>
            Fale com a gente em <a href={`mailto:${email}`}>{email}</a>.
        </p>
    );
}

export function LegalLinks() {
    return (
        <>
            <Link href="/terms">Termos de uso</Link> e a <Link href="/privacy">Política de privacidade</Link>
        </>
    );
}
