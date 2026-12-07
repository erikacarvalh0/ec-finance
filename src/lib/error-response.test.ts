import { Prisma } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { UnauthorizedError } from '@/lib/auth/require-user';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { toErrorResponse } from './error-response';

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }));

async function read(response: Response) {
    return { status: response.status, body: await response.json() };
}

function zodError() {
    return z.object({ name: z.string() }).safeParse({}).error;
}

describe('toErrorResponse', () => {
    it('maps UnauthorizedError to 401', async () => {
        expect(await read(toErrorResponse(new UnauthorizedError()))).toEqual({
            status: 401,
            body: { error: 'Unauthorized' },
        });
    });

    it('maps NotFoundError to 404 with its message or an override', async () => {
        expect(await read(toErrorResponse(new NotFoundError('Card not found')))).toEqual({
            status: 404,
            body: { error: 'Card not found' },
        });
        expect(
            await read(
                toErrorResponse(new NotFoundError('Investment not found'), { notFoundMessage: 'Snapshot not found' }),
            ),
        ).toEqual({ status: 404, body: { error: 'Snapshot not found' } });
    });

    it('maps ConflictError to 409 with its message', async () => {
        expect(
            await read(
                toErrorResponse(new ConflictError('Settled occurrences prevent editing'), {
                    invalidMessage: 'Invalid expense update',
                }),
            ),
        ).toEqual({ status: 409, body: { error: 'Settled occurrences prevent editing' } });
    });

    it('maps Prisma serialization conflicts (P2034) to 409', async () => {
        const error = new Prisma.PrismaClientKnownRequestError('Transaction failed', {
            code: 'P2034',
            clientVersion: 'test',
        });

        expect(await read(toErrorResponse(error))).toEqual({
            status: 409,
            body: { error: 'Update conflict; retry the request' },
        });
    });

    it('maps ValidationError to 400 with its message unless an invalid message is given', async () => {
        const error = new ValidationError('Invalid invoice period');

        expect(await read(toErrorResponse(error))).toEqual({
            status: 400,
            body: { error: 'Invalid invoice period' },
        });
        expect(await read(toErrorResponse(error, { invalidMessage: 'Invalid invoice payment data' }))).toEqual({
            status: 400,
            body: { error: 'Invalid invoice payment data' },
        });
    });

    it.each([
        ['ZodError', zodError()],
        ['SyntaxError', new SyntaxError('Unexpected token')],
    ])('maps %s to 400 without leaking its details', async (_name, error) => {
        expect(await read(toErrorResponse(error))).toEqual({
            status: 400,
            body: { error: 'Invalid request' },
        });
        expect(await read(toErrorResponse(error, { invalidMessage: 'Invalid expense' }))).toEqual({
            status: 400,
            body: { error: 'Invalid expense' },
        });
    });

    it('rethrows unknown errors, including plain errors with domain-like messages', () => {
        const unexpected = new Error('Card not found');

        expect(() => toErrorResponse(unexpected)).toThrow(unexpected);
        expect(() => toErrorResponse('boom')).toThrow('boom');

        const uniqueViolation = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
            code: 'P2002',
            clientVersion: 'test',
        });
        expect(() => toErrorResponse(uniqueViolation)).toThrow(uniqueViolation);
    });
});
