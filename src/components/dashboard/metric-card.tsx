'use client';

import { Card } from '@erikacarvalho/react/Card';
import type { ReactNode } from 'react';
import styles from './metric-card.module.css';

type MetricCardProps = {
    title: string;
    value: string;
    icon: ReactNode;
    children?: ReactNode;
};

export function MetricCard({ title, value, icon, children }: MetricCardProps) {
    return (
        <Card>
            <div className={styles.layout}>
                <span aria-hidden="true">{icon}</span>
                <div>
                    <h2>{title}</h2>
                    <strong className="metric">{value}</strong>
                    {children}
                </div>
            </div>
        </Card>
    );
}
