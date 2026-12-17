import { describe, expect, it, vi } from 'vitest';
import { setImportedExpenseFixed } from './fixed';

describe('setImportedExpenseFixed', () => {
    it('marks only the owner’s imported purchase as fixed, and back as variable', async () => {
        const updateMany = vi.fn().mockResolvedValue({ count: 1 });
        await setImportedExpenseFixed({ expense: { updateMany } } as never, 'owner', 'e1', true);
        await setImportedExpenseFixed({ expense: { updateMany } } as never, 'owner', 'e1', false);
        expect(updateMany.mock.calls).toEqual([
            [{ where: { id: 'e1', userId: 'owner', source: 'IMPORTED' }, data: { type: 'FIXED', fixedByUser: true } }],
            [
                {
                    where: { id: 'e1', userId: 'owner', source: 'IMPORTED' },
                    data: { type: 'VARIABLE', fixedByUser: true },
                },
            ],
        ]);
    });

    it('reports a missing or manual expense as not found', async () => {
        const updateMany = vi.fn().mockResolvedValue({ count: 0 });
        await expect(
            setImportedExpenseFixed({ expense: { updateMany } } as never, 'owner', 'e1', true),
        ).rejects.toThrow('Imported expense not found');
    });
});
