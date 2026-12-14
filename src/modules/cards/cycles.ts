import { getInvoicePeriod } from './invoice';

/** An earlier billing cycle: invoices up to `untilPeriod` (YYYY-MM, inclusive) used these days. */
export type PastCycle = { untilPeriod: string; closingDay: number; dueDay: number };

/** The card's current days plus the cycles it had before (in any order). */
export type CycledCard = { closingDay: number; dueDay: number; cycleHistory?: readonly PastCycle[] };

function nextPeriod(period: string) {
    const [year, month] = period.split('-').map(Number);
    const date = new Date(Date.UTC(year, month, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function previousPeriod(period: string) {
    const [year, month] = period.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 2, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Oldest first, each with the first invoice it covers (`from`, null for the oldest) and its last (`until`). */
function cyclesOf(card: CycledCard) {
    const past = [...(card.cycleHistory ?? [])].sort((a, b) => a.untilPeriod.localeCompare(b.untilPeriod));
    const all: { from: string | null; until: string | null; closingDay: number; dueDay: number }[] = [];
    let from: string | null = null;
    for (const cycle of past) {
        all.push({ from, until: cycle.untilPeriod, closingDay: cycle.closingDay, dueDay: cycle.dueDay });
        from = nextPeriod(cycle.untilPeriod);
    }
    all.push({ from, until: null, closingDay: card.closingDay, dueDay: card.dueDay });
    return all;
}

/** The closing and due days of the invoice of `period`. */
export function cycleForPeriod(card: CycledCard, period: string) {
    const cycle = cyclesOf(card).find((item) => item.until === null || period <= item.until)!;
    return { closingDay: cycle.closingDay, dueDay: cycle.dueDay };
}

/**
 * The invoice a purchase on `date` falls in. Each cycle covers its own range of
 * invoices: a purchase after the old cycle's last closing goes to the first
 * invoice of the new cycle, even when the new closing day comes later in the
 * month (that first invoice is then longer than usual), and never back into
 * an invoice the old cycle already closed.
 */
export function invoicePeriodFor(card: CycledCard, date: Date) {
    for (const cycle of cyclesOf(card)) {
        const period = getInvoicePeriod(date, cycle.closingDay);
        const clamped = cycle.from && period < cycle.from ? cycle.from : period;
        if (cycle.until === null || clamped <= cycle.until) return clamped;
    }
    throw new Error('Unreachable: the last cycle has no end');
}
