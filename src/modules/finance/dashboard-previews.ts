import { calculateGoalProgress } from '@/modules/goals/progress';
import type { LedgerExpense } from '@/modules/ledger/build';

/** The month's fixed expenses (manual or imported, cancelled ones left out), by due date, with their total. */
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
        rows: rows.map((row) => ({
            key: row.key,
            description: row.description,
            amountInCents: row.effectiveAmountInCents,
        })),
    };
}

/** Far enough to sort last, and finite, so two goals without a deadline compare as equal. */
const deadlineTime = (deadline: Date | null) => deadline?.getTime() ?? Number.MAX_SAFE_INTEGER;

/**
 * The goals' total saved, count and the three closest to completion, with the amount of the linked investments when
 * there are any. Goals with the same percentage go by deadline, those without one last. Completed goals come after
 * every goal in progress.
 */
export function previewGoals(
    goals: readonly { id: string; name: string; savedInCents: bigint; targetInCents: bigint; deadline: Date | null }[],
    funding: ReadonlyMap<string, { savedInCents: bigint }>,
) {
    const rows = goals.map(({ id, name, savedInCents, targetInCents, deadline }) => {
        const saved = funding.get(id)?.savedInCents ?? savedInCents;
        return {
            id,
            name,
            savedInCents: saved,
            targetInCents,
            deadline,
            percentage: calculateGoalProgress(saved, targetInCents).percentage,
        };
    });
    return {
        count: rows.length,
        savedInCents: rows.reduce((total, row) => total + row.savedInCents, BigInt(0)),
        rows: rows
            .sort(
                (a, b) =>
                    Number(a.percentage === 100) - Number(b.percentage === 100) ||
                    b.percentage - a.percentage ||
                    deadlineTime(a.deadline) - deadlineTime(b.deadline),
            )
            .slice(0, 3),
    };
}
