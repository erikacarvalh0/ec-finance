import { calculateGoalProgress } from '@/modules/goals/progress';
import type { LedgerExpense } from '@/modules/ledger/build';

/** The month's fixed expenses (manual or imported, cancelled ones left out): total, count and the first three. */
export function previewFixedExpenses(expenses: readonly LedgerExpense[]) {
    const rows = expenses
        .filter((expense) => expense.fixed && expense.status !== 'CANCELED')
        .sort(
            (a, b) =>
                a.dueDate.getTime() - b.dueDate.getTime() ||
                a.description.localeCompare(b.description, 'pt-BR') ||
                a.key.localeCompare(b.key),
        );
    return {
        count: rows.length,
        totalInCents: rows.reduce((total, row) => total + row.effectiveAmountInCents, BigInt(0)),
        rows: rows.slice(0, 3).map((row) => ({
            key: row.key,
            description: row.description,
            amountInCents: row.effectiveAmountInCents,
        })),
    };
}

/** The goals' total saved, count and the first three, with the amount of the linked investments when there are any. */
export function previewGoals(
    goals: readonly { id: string; name: string; savedInCents: bigint; targetInCents: bigint }[],
    funding: ReadonlyMap<string, { savedInCents: bigint }>,
) {
    const rows = goals.map(({ id, name, savedInCents, targetInCents }) => {
        const saved = funding.get(id)?.savedInCents ?? savedInCents;
        return {
            id,
            name,
            savedInCents: saved,
            targetInCents,
            percentage: calculateGoalProgress(saved, targetInCents).percentage,
        };
    });
    return {
        count: rows.length,
        savedInCents: rows.reduce((total, row) => total + row.savedInCents, BigInt(0)),
        rows: rows.slice(0, 3),
    };
}
