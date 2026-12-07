import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { UnauthorizedError } from '@/lib/auth/require-user';
import { ConflictError, NotFoundError } from '@/lib/errors';
import { unwrapActionResult } from './action-result';

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));
import { runAction } from './run-action';

describe('runAction', () => {
    it('returns ok when the task succeeds', async () => {
        await expect(runAction(async () => undefined)).resolves.toEqual({ ok: true });
    });

    it('maps domain errors to the API messages', async () => {
        await expect(
            runAction(async () => {
                throw new UnauthorizedError();
            }),
        ).resolves.toEqual({ ok: false, error: 'Unauthorized' });
        await expect(
            runAction(async () => {
                throw new NotFoundError('Category not found');
            }),
        ).resolves.toEqual({ ok: false, error: 'Category not found' });
        await expect(
            runAction(async () => {
                throw new ConflictError('Conflito');
            }),
        ).resolves.toEqual({ ok: false, error: 'Conflito' });
        await expect(
            runAction(
                async () => {
                    z.string().parse(1);
                },
                { invalidMessage: 'Invalid expense' },
            ),
        ).resolves.toEqual({ ok: false, error: 'Invalid expense' });
    });

    it('rethrows unexpected errors', async () => {
        await expect(
            runAction(async () => {
                throw new Error('db down');
            }),
        ).rejects.toThrow('db down');
    });
});

describe('unwrapActionResult', () => {
    it('throws the action error, or the fallback', () => {
        expect(unwrapActionResult({ ok: true, data: 'dados' }, 'x')).toBe('dados');
        expect(() => unwrapActionResult({ ok: false, error: 'Falhou' }, 'x')).toThrow('Falhou');
        expect(() => unwrapActionResult({ ok: false, error: '' }, 'Padrão')).toThrow('Padrão');
    });
});
