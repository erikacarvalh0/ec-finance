import type { FinancialGoalMovement } from '@prisma/client';
import type { LiveRow } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';

// A goal movement as a row of the goal's history table: client-safe, used by
// the page and by the movement dialog for a just-recorded movement (see live-list).

export type Movement = Pick<FinancialGoalMovement, 'id' | 'type' | 'amountInCents' | 'createdAt'>;

export function goalMovementItem(movement: Movement): LiveRow {
    return {
        id: movement.id,
        node: (
            <tr key={movement.id}>
                <td>{formatDate(movement.createdAt)}</td>
                <td>{movement.type === 'DEPOSIT' ? 'Aporte' : 'Retirada'}</td>
                <td data-align="end">{formatCurrency(movement.amountInCents)}</td>
            </tr>
        ),
    };
}
