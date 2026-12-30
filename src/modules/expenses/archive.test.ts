import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setExpenseArchived } from './archive';

// Archiving from a month on is covered in archive-from-month.integration.test.ts.
const findFirst = vi.fn();
const update = vi.fn();
const tx = { expense: { findFirst, update } };
const database = {
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
} as unknown as Parameters<typeof setExpenseArchived>[0];

describe('expenses archive and restore', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        findFirst.mockResolvedValue({ id: 'record-a', userId: 'owner-a' });
    });

    it('archives only the authenticated owner record', async () => {
        await expect(setExpenseArchived(database, 'owner-a', 'record-a', true)).resolves.toBe(true);
        expect(findFirst).toHaveBeenCalledWith({ where: { id: 'record-a', userId: 'owner-a', archivedAt: null } });
        expect(update).toHaveBeenCalledWith({
            where: { id: 'record-a', userId: 'owner-a' },
            data: { archivedAt: expect.any(Date) },
        });
    });

    it('restores only a previously archived owner record', async () => {
        await expect(setExpenseArchived(database, 'owner-a', 'record-a', false)).resolves.toBe(true);
        expect(findFirst).toHaveBeenCalledWith({
            where: { id: 'record-a', userId: 'owner-a', archivedAt: { not: null } },
        });
        expect(update).toHaveBeenCalledWith({
            where: { id: 'record-a', userId: 'owner-a' },
            data: { archivedAt: null },
        });
    });

    it('does not disclose missing or other-user records', async () => {
        findFirst.mockResolvedValue(null);
        await expect(setExpenseArchived(database, 'owner-a', 'missing', true)).resolves.toBe(false);
        expect(update).not.toHaveBeenCalled();
    });

    it('rejects anonymous users and blank record identifiers', async () => {
        await expect(setExpenseArchived(database, ' ', 'record-a', true)).rejects.toThrow();
        await expect(setExpenseArchived(database, 'owner-a', ' ', true)).rejects.toThrow();
        expect(findFirst).not.toHaveBeenCalled();
    });
});
