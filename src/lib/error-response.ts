import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { UnauthorizedError } from '@/lib/auth/require-user';
import { ConflictError, NotFoundError, RateLimitError, ValidationError } from '@/lib/errors';

export type ErrorResponseOptions = {
    /** Body for every 400; defaults to the ValidationError message. */
    invalidMessage?: string;
    /** Body for 404; defaults to the NotFoundError message. */
    notFoundMessage?: string;
};

/**
 * Maps known errors to the API's JSON error responses and rethrows anything
 * else, so unexpected failures still surface as 500s.
 */
export function toErrorResponse(error: unknown, options: ErrorResponseOptions = {}): Response {
    if (error instanceof UnauthorizedError) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof RateLimitError) {
        return Response.json(
            { error: error.message },
            { status: 429, headers: { 'Retry-After': String(error.retryAfterInSeconds) } },
        );
    }

    if (error instanceof NotFoundError) {
        return Response.json({ error: options.notFoundMessage ?? error.message }, { status: 404 });
    }

    if (error instanceof ConflictError) {
        return Response.json({ error: error.message }, { status: 409 });
    }

    // Serializable transactions that collide; the client may retry.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        return Response.json({ error: 'Update conflict; retry the request' }, { status: 409 });
    }

    if (error instanceof ValidationError || error instanceof z.ZodError || error instanceof SyntaxError) {
        const fallback = error instanceof ValidationError ? error.message : 'Invalid request';
        return Response.json({ error: options.invalidMessage ?? fallback }, { status: 400 });
    }

    throw error;
}
