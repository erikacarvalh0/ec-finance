import { chargeAt, paidOnItsOwn } from '@/modules/ledger/charges';
import { currentDate } from '@/lib/local-date';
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
        paymentMethod?: string;
        /** The months it is limited to, when the rest was archived. */
        startsOn?: string;
        endsOn?: string;
    },
    occurrences: InstallmentOccurrence[],
    today = currentDate(),
) {
    const byMonth = new Map(occurrences.map((item) => [item.month, item]));

    const start = new Date(expense.firstDueDate);
    const schedule = {
        amountInCents: BigInt(expense.amountInCents),
        installments: expense.installments,
        type: 'VARIABLE' as const,
        date: start,
        createdAt: start,
        startsOn: expense.startsOn ? new Date(expense.startsOn) : null,
        endsOn: expense.endsOn ? new Date(expense.endsOn) : null,
    };
    // The month ledger's installment rule (ledger/charges), so the list matches the totals.
    return Array.from({ length: expense.installments }, (_, offset) => offset)
        .flatMap((offset) => {
            const charge = chargeAt(schedule, offset);
            return charge ? [{ ...charge, dueDate: addMonthsClamped(start, offset) }] : [];
        })
        .map((item) => {
            const date = item.dueDate.toISOString().slice(0, 10);
            const occurrence = byMonth.get(date.slice(0, 7));
            const debited = paidOnItsOwn(expense.paymentMethod ?? '', item.dueDate, today);

            return {
                number: item.installmentNumber,
                date,
                amountInCents: item.amountInCents,
                status: occurrence?.status ?? (debited ? 'SETTLED' : 'PENDING'),
                actualAmountInCents:
                    occurrence?.actualAmountInCents == null
                        ? item.amountInCents
                        : BigInt(occurrence.actualAmountInCents),
            };
        });
}
