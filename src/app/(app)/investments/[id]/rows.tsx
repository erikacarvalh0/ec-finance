import type { LiveRow } from '@/components/live-list';
import { SnapshotRowActions } from '@/components/investments/investment-actions';
import { formatDate } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { utcDate } from '@/lib/period';

// Table rows of the investment detail page, shared by the page and the dialogs
// that add to them. Both tables list the newest first, so added rows go on top.

type Snapshot = { id: string; amountInCents: bigint | string; recordedAt: Date | string };
type Cashflow = { id: string; type: string; amountInCents: bigint | string; occurredAt: Date | string };

const isoDate = (value: Date | string) => (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);
const shownDate = (value: Date | string) => formatDate(utcDate(isoDate(value)));

export function snapshotItem(investmentId: string, investmentName: string, snapshot: Snapshot): LiveRow {
    const plain = {
        id: snapshot.id,
        amountInCents: snapshot.amountInCents.toString(),
        recordedAt: isoDate(snapshot.recordedAt),
    };
    return {
        id: snapshot.id,
        node: (
            <tr key={snapshot.id}>
                <td>{shownDate(snapshot.recordedAt)}</td>
                <td data-align="end">{formatCurrency(BigInt(plain.amountInCents))}</td>
                <td data-align="end">
                    <SnapshotRowActions investment={{ id: investmentId, name: investmentName }} snapshot={plain} />
                </td>
            </tr>
        ),
    };
}

export function cashflowItem(cashflow: Cashflow): LiveRow {
    return {
        id: cashflow.id,
        node: (
            <tr key={cashflow.id}>
                <td>{shownDate(cashflow.occurredAt)}</td>
                <td>{cashflow.type === 'DEPOSIT' ? 'Aporte' : 'Resgate'}</td>
                <td data-align="end">{formatCurrency(BigInt(cashflow.amountInCents.toString()))}</td>
            </tr>
        ),
    };
}
