import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { withSerializableRetry } from './serializable';

const conflict = () => new Prisma.PrismaClientKnownRequestError('conflict', { code: 'P2034', clientVersion: 'test' });

describe('withSerializableRetry', () => {
    it('retries a serialization failure and returns the result', async () => {
        const run = vi.fn().mockRejectedValueOnce(conflict()).mockResolvedValueOnce('ok');
        await expect(withSerializableRetry(run, { baseDelayMs: 0 })).resolves.toBe('ok');
        expect(run).toHaveBeenCalledTimes(2);
    });

    it('gives up after the last attempt with the conflict', async () => {
        const run = vi.fn().mockRejectedValue(conflict());
        await expect(withSerializableRetry(run, { attempts: 3, baseDelayMs: 0 })).rejects.toMatchObject({
            code: 'P2034',
        });
        expect(run).toHaveBeenCalledTimes(3);
    });

    it('tries five times by default', async () => {
        const run = vi.fn().mockRejectedValue(conflict());
        await expect(withSerializableRetry(run, { baseDelayMs: 0 })).rejects.toMatchObject({ code: 'P2034' });
        expect(run).toHaveBeenCalledTimes(5);
    });

    it('does not retry other errors', async () => {
        const duplicate = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' });
        const run = vi.fn().mockRejectedValue(duplicate);
        await expect(withSerializableRetry(run, { baseDelayMs: 0 })).rejects.toBe(duplicate);
        expect(run).toHaveBeenCalledTimes(1);
    });
});
