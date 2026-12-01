import type { InvestmentCashflow, InvestmentSnapshot } from '@prisma/client';
import type { LiveRow } from '@/components/live-list';
import { InvestmentSnapshotEditor } from '@/components/finance/investment-snapshot-editor';

// List items of the investment detail tabs, shared by the page and the actions
// that add to them. `order` matches the page's ascending sort by date.

export function snapshotItem(investmentId: string, snapshot: Pick<InvestmentSnapshot, 'id' | 'amountInCents' | 'recordedAt'>): LiveRow {
    return {
        id: snapshot.id,
        order: snapshot.recordedAt.toISOString(),
        node: <li>
            {snapshot.recordedAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
            {' — R$ '}
            {(Number(snapshot.amountInCents) / 100).toFixed(2)}
            <InvestmentSnapshotEditor
                investmentId={investmentId}
                snapshot={{
                    id: snapshot.id,
                    amountInCents: snapshot.amountInCents.toString(),
                    recordedAt: snapshot.recordedAt.toISOString().slice(0, 10),
                }}
            />
        </li>,
    };
}

export function cashflowItem(cashflow: Pick<InvestmentCashflow, 'id' | 'type' | 'amountInCents' | 'occurredAt'>): LiveRow {
    return {
        id: cashflow.id,
        order: cashflow.occurredAt.toISOString(),
        node: <li>
            {cashflow.occurredAt.toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
            {' — '}
            {cashflow.type === 'DEPOSIT' ? 'Aporte' : 'Resgate'}
            {': R$ '}
            {(Number(cashflow.amountInCents) / 100).toFixed(2)}
        </li>,
    };
}
