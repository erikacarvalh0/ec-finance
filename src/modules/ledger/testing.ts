import { vi } from 'vitest';
import type { LedgerDatabase } from './repository';

type Rows = Partial<Record<keyof LedgerDatabase, unknown[]>>;

/** A ledger database whose every findMany resolves to the given rows (none by default), for unit tests. */
export function fakeLedgerDatabase(rows: Rows = {}) {
    const models = [
        'creditCard',
        'expense',
        'transaction',
        'income',
        'expenseOccurrence',
        'incomeOccurrence',
        'invoicePayment',
    ] as const;
    return Object.fromEntries(
        models.map((model) => [model, { findMany: vi.fn().mockResolvedValue(rows[model] ?? []) }]),
    ) as unknown as LedgerDatabase & Record<(typeof models)[number], { findMany: ReturnType<typeof vi.fn> }>;
}
