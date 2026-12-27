import { currentMonth } from '@/lib/local-date';
import { isPeriod, periodIndex, periodStart, shiftPeriod } from '@/lib/period';

export interface ReportMonthFilter {
    from?: string;
    to?: string;
}

export function parseReportMonthRange(filter: ReportMonthFilter, now: Date = new Date()) {
    const lastPeriod = filter.to ?? currentMonth(now);
    const fromPeriod = filter.from ?? shiftPeriod(currentMonth(now), -5);
    if ((filter.from === undefined) !== (filter.to === undefined) || !isPeriod(fromPeriod) || !isPeriod(lastPeriod)) {
        throw new Error('Invalid reporting month range');
    }
    const count = periodIndex(lastPeriod) - periodIndex(fromPeriod) + 1;
    if (count < 1 || count > 12) {
        throw new Error('Invalid reporting month range');
    }
    return { from: periodStart(fromPeriod), count, lastPeriod };
}
