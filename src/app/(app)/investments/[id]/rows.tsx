import type { InvestmentCashflow, InvestmentSnapshot } from '@prisma/client';
import type { LiveRow } from '@/components/live-list';
import { InvestmentSnapshotEditor } from '@/components/finance/investment-snapshot-editor';
import { formatDate } from '@/lib/format';
import { formatCurrency } from '@/lib/money';

// List items of the investment detail tabs, shared by the page and the actions
// that add to them. `order` matches the page's ascending sort by date.

export function snapshotItem(
    investmentId: string,
    snapshot: Pick<InvestmentSnapshot, 'id' | 'amountInCents' | 'recordedAt'>,
): LiveRow {
    return {
        id: snapshot.id,
        order: snapshot.recordedAt.toISOString(),
        // The editor also renders the date and amount, so a correction shows right away.
        node: (
            <li>
                <InvestmentSnapshotEditor
                    investmentId={investmentId}
                    snapshot={{
                        id: snapshot.id,
                        amountInCents: snapshot.amountInCents.toString(),
                        recordedAt: snapshot.recordedAt.toISOString().slice(0, 10),
                    }}
                />
            </li>
        ),
    };
}

export function cashflowItem(
    cashflow: Pick<InvestmentCashflow, 'id' | 'type' | 'amountInCents' | 'occurredAt'>,
): LiveRow {
    return {
        id: cashflow.id,
        order: cashflow.occurredAt.toISOString(),
        node: (
            <li>
                {formatDate(cashflow.occurredAt)}
                {' — '}
                {cashflow.type === 'DEPOSIT' ? 'Aporte' : 'Resgate'}
                {': '}
                {formatCurrency(cashflow.amountInCents)}
            </li>
        ),
    };
}
