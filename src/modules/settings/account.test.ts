import { describe, expect, it, vi } from 'vitest';
import { deleteAccount } from './account';

describe('deleteAccount', () => {
    it('deletes only the given user', async () => {
        const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
        await deleteAccount({ user: { deleteMany } } as never, 'owner');
        expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'owner' } });
    });

    it('reports a missing account as not found', async () => {
        const deleteMany = vi.fn().mockResolvedValue({ count: 0 });
        await expect(deleteAccount({ user: { deleteMany } } as never, 'owner')).rejects.toThrow('Account not found');
    });

    it('requires a user', async () => {
        await expect(deleteAccount({ user: { deleteMany: vi.fn() } } as never, ' ')).rejects.toThrow();
    });
});
