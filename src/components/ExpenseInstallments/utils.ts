import { chargeAt } from '@/modules/ledger/charges';
import { addMonthsClamped } from '@/lib/period';

export type InstallmentOccurrence = {
    month: string;
    status: 'PENDING' | 'SETTLED' | 'CANCELED';
    actualAmountInCents: string | null;
};

export function getExpenseInstallments(
    expense: {
        id: string;
        description: string;
        amountInCents: string;
        firstDueDate: string;
        installments: number;
    },
    occurrences: InstallmentOccurrence[],
) {
    const byMonth = new Map(occurrences.map((item) => [item.month, item]));

    const start = new Date(expense.firstDueDate);
    const schedule = {
        amountInCents: BigInt(expense.amountInCents),
        installments: expense.installments,
        type: 'VARIABLE' as const,
        date: start,
        createdAt: start,
    };
    // The month ledger's installment rule (ledger/charges), so the list matches the totals.
    return Array.from({ length: expense.installments }, (_, offset) => ({
        ...chargeAt(schedule, offset)!,
        dueDate: addMonthsClamped(start, offset),
    })).map((item) => {
        const date = item.dueDate.toISOString().slice(0, 10);
        const occurrence = byMonth.get(date.slice(0, 7));

        return {
            number: item.installmentNumber,
            date,
            amountInCents: item.amountInCents,
            status: occurrence?.status ?? 'PENDING',
            actualAmountInCents:
                occurrence?.actualAmountInCents == null ? item.amountInCents : BigInt(occurrence.actualAmountInCents),
        };
    });
}
