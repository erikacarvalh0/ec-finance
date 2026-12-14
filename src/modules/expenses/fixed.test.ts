import { describe, expect, it, vi } from 'vitest';
import { markImportedExpenseFixed } from './fixed';

describe('markImportedExpenseFixed', () => {
    it('marks only the owner’s imported purchase', async () => {
        const updateMany = vi.fn().mockResolvedValue({ count: 1 });
        await markImportedExpenseFixed({ expense: { updateMany } } as never, 'owner', 'e1');
        expect(updateMany).toHaveBeenCalledWith({
            where: { id: 'e1', userId: 'owner', source: 'IMPORTED' },
            data: { type: 'FIXED' },
        });
    });

    it('reports a missing or manual expense as not found', async () => {
        const updateMany = vi.fn().mockResolvedValue({ count: 0 });
        await expect(markImportedExpenseFixed({ expense: { updateMany } } as never, 'owner', 'e1')).rejects.toThrow(
            'Imported expense not found',
        );
    });
});
