import { getInvoiceDueDate } from '@/modules/cards/invoice';
import { cycleForPeriod, invoicePeriodFor, type PastCycle } from '@/modules/cards/cycles';
import { allocateInstallmentToMonth } from './installment-allocation';

type CardCycle = { closingDay: number | null; dueDay: number | null; cycleHistory?: readonly PastCycle[] };
type CardInstallment = { amountInCents: bigint; installments: number; date: Date };

/**
 * Projects manual card purchases into the calendar month when each invoice
 * is due, rather than the purchase month. This does not create a second
 * expense for an imported or linked transaction.
 */
export function allocateCardInstallmentToDueMonth(expense: CardInstallment, card: CardCycle, period: string): bigint {
    if (card.closingDay === null || card.dueDay === null) {
        throw new Error('Card billing cycle is not configured');
    }
    const cycled = { closingDay: card.closingDay, dueDay: card.dueDay, cycleHistory: card.cycleHistory };
    const firstInvoice = invoicePeriodFor(cycled, expense.date);
    const [year, month] = firstInvoice.split('-').map(Number);
    let total = BigInt(0);
    for (let index = 0; index < expense.installments; index += 1) {
        const invoiceDate = new Date(Date.UTC(year, month - 1 + index, 1));
        const invoicePeriod = `${invoiceDate.getUTCFullYear()}-${String(invoiceDate.getUTCMonth() + 1).padStart(2, '0')}`;
        const cycle = cycleForPeriod(cycled, invoicePeriod);
        const dueDate = getInvoiceDueDate(invoicePeriod, cycle.closingDay, cycle.dueDay);
        const duePeriod = `${dueDate.getUTCFullYear()}-${String(dueDate.getUTCMonth() + 1).padStart(2, '0')}`;
        if (duePeriod === period) {
            total += allocateInstallmentToMonth(
                {
                    ...expense,
                    date: new Date(Date.UTC(year, month - 1, 1)),
                },
                invoicePeriod,
            );
        }
    }
    return total;
}
