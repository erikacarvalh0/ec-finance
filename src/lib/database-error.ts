import { Prisma } from '@prisma/client';

/**
 * Prisma puts the values of the refused record in the message of two kinds of
 * error, and unhandled errors are logged. Rewrites the message (in place, so
 * `instanceof` and the stack still work) to say what failed without the values.
 */
export function withoutRecordValues(error: unknown, operation: string): unknown {
    let message: string;
    if (error instanceof Prisma.PrismaClientValidationError) {
        const argument = /Argument `(\w+)`|argument `(\w+)`/.exec(error.message);
        const name = argument?.[1] ?? argument?.[2];
        message = `Invalid arguments in ${operation}${name ? ` (${name})` : ''}`;
    } else if (error instanceof Prisma.PrismaClientUnknownRequestError) {
        const code = /code: "(\w{5})"/.exec(error.message)?.[1];
        const constraint = /constraint \\*"(\w+)/.exec(error.message)?.[1];
        message = `Database error in ${operation}: ${[code, constraint].filter(Boolean).join(' ') || 'unknown'}`;
    } else {
        return error;
    }
    const frames = error.stack?.split('\n').filter((line) => /^\s+at /.test(line)) ?? [];
    error.message = message;
    error.stack = [`${error.name}: ${message}`, ...frames].join('\n');
    return error;
}
