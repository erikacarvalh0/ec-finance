'use client';

import type { ReactNode } from 'react';
import { ArrowUp, ArrowDown, Calendar, Wallet, CreditCard } from '@erikacarvalho/react/Icons';
import styles from './index.module.css';

const icons = {
    income: ArrowUp,
    expense: ArrowDown,
    balance: Wallet,
    average: Calendar,
    variation: ArrowUp,
    calendar: Calendar,
    card: CreditCard,
    investment: Wallet,
    deposit: ArrowUp,
    withdrawal: ArrowDown,
    limit: Wallet,
    percentage: ArrowUp,
};

type IndicatorCardProps = {
    title: string;
    value: ReactNode;
    icon: keyof typeof icons | ReactNode;
    detail?: ReactNode;
    children?: ReactNode;
    footer?: ReactNode;
    highlighted?: boolean;
    tone?: 'positive' | 'negative';
};

export function IndicatorCard({
    title,
    value,
    icon,
    detail,
    children,
    footer,
    tone,
    highlighted,
}: IndicatorCardProps) {
    const Icon = typeof icon === 'string' ? icons[icon as keyof typeof icons] : undefined;

    return (
        <article className={styles['indicator-card']} data-highlighted={highlighted || undefined}>
            <div className={styles['indicator-card__row']}>
                <span className={styles['indicator-card__icon']} aria-hidden="true">
                    {Icon ? <Icon /> : icon}
                </span>
                <div className={styles['indicator-card__content']}>
                    <h2 className={styles['indicator-card__title']}>{title}</h2>
                    <strong className={styles['indicator-card__value']} data-tone={tone}>
                        {value}
                    </strong>
                    {detail && (
                        <small className={styles['indicator-card__detail']}>{detail}</small>
                    )}
                    {children}
                </div>
            </div>
            {footer && (
                <div className={styles['indicator-card__footer']}>{footer}</div>
            )}
        </article>
    );
}

export function IndicatorGrid({ children, label }: { children: ReactNode; label: string }) {
    return (
        <section className={styles['indicator-grid']} aria-label={label}>
            {children}
        </section>
    );
}
