import type { ReactNode } from 'react';
import styles from './index.module.css';

export type ExpenseDetailsData = {
    description: string;
    amount: string;
    type: string;
    category: string;
    paymentMethod: string;
    date: string;
    /** When it was bought, if not the day it is paid (a card purchase). */
    purchaseDate?: string;
    installments: string;
    status: string;
};

export function ExpenseDetails({
    expense,
    children,
    footer,
}: {
    expense: ExpenseDetailsData;
    children?: ReactNode;
    footer?: ReactNode;
}) {
    const fields = [
        ['Tipo', expense.type],
        ['Categoria', expense.category],
        ['Forma de pagamento', expense.paymentMethod],
        ['Vencimento', expense.date],
        ['Data da compra', expense.purchaseDate ?? expense.date],
        ['Parcelas', expense.installments],
        ['Status', expense.status],
    ];

    return (
        <section className={styles['expense-details']}>
            <div className={styles['expense-details__summary']}>
                <strong>{expense.description}</strong>
                <strong className={styles['expense-details__amount']}>{expense.amount}</strong>
            </div>
            <dl className={styles['expense-details__fields']}>
                {fields.map(([label, value]) => (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            {children}
            {footer && <footer className={styles['expense-details__footer']}>{footer}</footer>}
        </section>
    );
}
