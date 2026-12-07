import type { FinancialGoalMovement } from '@prisma/client';
import type { LiveRow } from '@/components/live-list';
import { formatCurrency } from '@/lib/money';
import { formatDate } from '@/lib/format';

// A goal movement in the goal's history: client-safe, used by the page and by
// the movement form for a just-recorded movement (see live-list).

export type Movement = Pick<FinancialGoalMovement, 'id' | 'type' | 'amountInCents' | 'createdAt'>;

export function goalMovementItem(movement: Movement): LiveRow {
    return {
        id: movement.id,
        node: (
            <>
                {formatDate(movement.createdAt)}
                {' — '}
                {movement.type === 'DEPOSIT' ? 'Aporte' : 'Retirada'}
                {': '}
                {formatCurrency(movement.amountInCents)}
            </>
        ),
    };
}
