import Link from 'next/link';
import type { LiveRow } from '@/components/live-list';
import { InvestmentRowActions } from '@/components/investments/investment-actions';
import { CategoryBadge } from '@/components/category-badge';
import { investmentTypeColor } from '@/modules/investments/types';
import styles from './page.module.css';

// Client-safe (no server imports): the page renders its rows with it, and the
// registration form renders a just-created investment from the action's data.

export type InvestmentRowData = {
    id: string;
    name: string;
    product: string | null;
    type: string | null;
    institution: string | null;
    contractedRate: string | null;
    balance: string;
    valuedAt: string;
    share: string;
    status: string;
    archived: boolean;
};

export function investmentRow(i: InvestmentRowData): LiveRow {
    return {
        id: i.id,
        node: (
            <tr key={i.id}>
                <td className={styles.nameCell}>
                    <Link className={styles.investmentLink} href={'/investments/' + i.id}>
                        <strong>{i.name}</strong>
                    </Link>
                    <small className={styles.product}>{i.product}</small>
                </td>
                <td>
                    <CategoryBadge name={i.type ?? 'Não informado'} color={investmentTypeColor(i.type)} />
                </td>
                <td>{i.institution ?? '—'}</td>
                <td data-align="end">{i.balance}</td>
                <td>{i.valuedAt}</td>
                <td data-align="end">{i.share}</td>
                <td>
                    <span className={styles.badge} data-status={i.status}>
                        {i.status}
                    </span>
                </td>
                <td data-align="end">
                    <InvestmentRowActions
                        investment={{
                            id: i.id,
                            name: i.name,
                            type: i.type,
                            institution: i.institution,
                            product: i.product,
                            contractedRate: i.contractedRate,
                            archived: i.archived,
                        }}
                    />
                </td>
            </tr>
        ),
    };
}
