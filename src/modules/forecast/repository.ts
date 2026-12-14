import { getUserLedger, type LedgerDatabase } from '@/modules/ledger/repository';

/** The planning view of `months` months from `start`: the month ledger itself (see modules/ledger). */
export async function getUserCashflowForecast(database: LedgerDatabase, userId: string, start: Date, months = 6) {
    if (!Number.isInteger(months) || months < 1 || months > 24) {
        throw new Error('Invalid forecast window');
    }
    return getUserLedger(database, userId, start, months);
}
