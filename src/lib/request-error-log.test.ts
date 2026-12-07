import { describe, expect, it } from 'vitest';
import { requestErrorLogLine } from './request-error-log';

const context = {
    routerKind: 'App Router',
    routePath: '/cards/[id]/invoices/[period]',
    routeType: 'render',
    renderSource: 'server-rendering',
    revalidateReason: undefined,
} as const;

describe('requestErrorLogLine', () => {
    it('logs the digest and route pattern as one JSON line', () => {
        const error = Object.assign(new Error('Database unavailable'), { digest: '1234567890' });
        expect(JSON.parse(requestErrorLogLine(error, 'GET', context))).toEqual({
            level: 'error',
            event: 'request_error',
            digest: '1234567890',
            method: 'GET',
            route: '/cards/[id]/invoices/[period]',
            routeType: 'render',
            renderSource: 'server-rendering',
            name: 'Error',
            message: 'Database unavailable',
        });
    });

    it('truncates long messages and accepts non-Error values', () => {
        const line = JSON.parse(requestErrorLogLine('x'.repeat(1000), 'POST', { ...context, renderSource: undefined }));
        expect(line).toMatchObject({ digest: null, name: 'Error', renderSource: null });
        expect(line.message).toHaveLength(300);
    });
});
