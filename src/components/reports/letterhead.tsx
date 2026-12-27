import { Logo } from '@/components/logo';
import styles from './letterhead.module.css';

const dateTime = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
});

/** The top of the printed report, in the brand's colors. Only on paper: the screen has the page's own header. */
export function Letterhead({ period, category, now }: { period: string; category: string; now: Date }) {
    return (
        <header className={styles.letterhead}>
            <Logo negative />
            <div>
                <h1>Relatório financeiro</h1>
                <p>{period}</p>
                <p className={styles.details}>
                    Categoria: {category} · Dados de {dateTime.format(now)}
                </p>
            </div>
        </header>
    );
}
