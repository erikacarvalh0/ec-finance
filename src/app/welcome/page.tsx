import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { Logo } from '@/components/logo';
import { formatCurrency } from '@/lib/money';
import styles from './page.module.css';

const title = 'Finance | Saiba quanto sobra no mês';
const description =
    'Um app gratuito que junta entradas, despesas, faturas e metas e mostra quanto sobra agora e nos próximos meses.';

export const metadata: Metadata = { title, description, openGraph: { title, description, locale: 'pt_BR' } };

/** Sample amounts, in cents. January's leftover is its income minus its expenses. */
const income = 520000;
const expenses = 386000;
const leftovers = [
    { month: 'Janeiro', cents: income - expenses },
    { month: 'Fevereiro', cents: 152000 },
    { month: 'Março', cents: 118000 },
    { month: 'Abril', cents: 176000 },
];
const largest = Math.max(...leftovers.map(({ cents }) => cents));

const features = [
    {
        title: 'Importe a fatura do cartão',
        text: 'Envie o arquivo em PDF, Excel, CSV ou OFX, confira as compras e salve só as que quiser.',
    },
    {
        title: 'Veja os próximos meses',
        text: 'Salário, contas fixas e parcelas já entram na previsão. Dá para simular um gasto antes de assumir.',
    },
    {
        title: 'Acompanhe suas metas',
        text: 'Registre o que já guardou ou ligue a meta aos seus investimentos e siga pelos saldos deles.',
    },
    {
        title: 'Defina limites por categoria',
        text: 'Escolha quanto quer gastar em mercado, lazer ou transporte e veja quanto ainda cabe no mês.',
    },
];

/** Landing page. Visitors without a session see it at "/" (see `rewrites` in next.config.ts). */
export default async function WelcomePage() {
    // Rendered per request: the CSP (src/proxy.ts) needs a fresh nonce on the page's scripts.
    await connection();

    return (
        <>
            <header className={styles.hero}>
                <div className={`${styles.column} ${styles.top}`}>
                    <Logo negative />
                    <Link className={styles.signIn} href="/sign-in">
                        Entrar
                    </Link>
                </div>
            </header>

            <main className={styles.main}>
                <div className={styles.hero}>
                    <div className={`${styles.column} ${styles.intro}`}>
                        <div className={styles.pitch}>
                            <h1 className={styles.title}>Saiba quanto sobra no mês, antes de o mês acabar</h1>
                            <p className={styles.lead}>
                                O Finance junta entradas, despesas, faturas e metas e mostra quanto sobra agora e nos
                                próximos meses.
                            </p>
                            <Link className={styles.start} href="/sign-in">
                                Começar grátis
                            </Link>
                            <p className={styles.note}>Você entra com a sua conta Google.</p>
                        </div>
                        <Example />
                    </div>
                </div>

                <section className={`${styles.column} ${styles.section}`} aria-labelledby="features-title">
                    <h2 id="features-title">Do gasto de hoje ao plano do ano</h2>
                    <ul className={styles.features}>
                        {features.map((feature) => (
                            <li key={feature.title}>
                                <h3>{feature.title}</h3>
                                <p>{feature.text}</p>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className={styles.privacy} aria-labelledby="privacy-title">
                    <div className={`${styles.column} ${styles.section} ${styles.split}`}>
                        <h2 id="privacy-title">A senha do banco fica com você</h2>
                        <div className={styles.promises}>
                            <p>O Finance não se conecta à sua conta bancária e não movimenta o seu dinheiro.</p>
                            <p>Não vendemos os seus dados e não mostramos anúncios.</p>
                            <p>Você pode excluir a conta e tudo o que registrou quando quiser.</p>
                            <Link href="/privacy">Ler a Política de privacidade</Link>
                        </div>
                    </div>
                </section>
            </main>

            <footer className={`${styles.column} ${styles.footer}`}>
                <Logo />
                <nav aria-label="Informações legais">
                    <Link href="/terms">Termos de uso</Link>
                    <Link href="/privacy">Privacidade</Link>
                </nav>
            </footer>
        </>
    );
}

/** What the app answers, with sample amounts. */
function Example() {
    return (
        <figure className={styles.example}>
            <p className={styles.exampleLabel}>Sobra em janeiro</p>
            <p className={styles.exampleTotal}>{formatCurrency(income - expenses)}</p>
            <dl className={styles.amounts}>
                <div>
                    <dt>Entradas</dt>
                    <dd>{formatCurrency(income)}</dd>
                </div>
                <div>
                    <dt>Despesas e faturas</dt>
                    <dd>{formatCurrency(expenses)}</dd>
                </div>
            </dl>
            <ul className={styles.months} aria-label="Sobra nos próximos meses">
                {leftovers.map(({ month, cents }) => (
                    <li key={month}>
                        <span>{month}</span>
                        <span className={styles.track} aria-hidden="true">
                            <span style={{ width: `${(cents / largest) * 100}%` }} />
                        </span>
                        <span className={styles.amount}>{formatCurrency(cents)}</span>
                    </li>
                ))}
            </ul>
            <figcaption>Valores de exemplo</figcaption>
        </figure>
    );
}
