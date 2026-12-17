// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTextPdf } from '@/test/pdf';
import { PDF_INVOICES } from '@/test/invoices';
import { portoInvoice } from '@/test/xlsx';

const mocks = vi.hoisted(() => ({ requireCurrentUserId: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ enforceRateLimit: vi.fn() }));
vi.mock('@/lib/auth/require-user', () => {
    class UnauthorizedError extends Error {
        constructor() {
            super('Authentication required');
            this.name = 'UnauthorizedError';
        }
    }
    return { requireCurrentUserId: mocks.requireCurrentUserId, UnauthorizedError };
});

import { UnauthorizedError } from '@/lib/auth/require-user';
import { RateLimitError } from '@/lib/errors';
import { enforceRateLimit } from '@/lib/rate-limit';
import { POST } from './route';

// Invented invoice: due 03 DEC 2026, one purchase and one refund.
const invoice = buildTextPdf([
    { page: 1, x: 325, y: 782, text: 'FATURA 03 DEZ 2026' },
    { page: 1, x: 130, y: 734, text: 'DE 27 OUT A 26 NOV' },
    { page: 1, x: 50, y: 732, text: 'TRANSAÇÕES' },
    { page: 1, x: 123, y: 640, text: '05 NOV' },
    { page: 1, x: 172, y: 639, text: '•••• 1111' },
    { page: 1, x: 214, y: 639, text: 'Padaria Teste' },
    { page: 1, x: 503, y: 639, text: 'R$ 18,90' },
    { page: 1, x: 123, y: 618, text: '20 NOV' },
    { page: 1, x: 185, y: 617, text: 'Estorno de “Loja”' },
    { page: 1, x: 498, y: 617, text: '-R$ 5,00' },
]);

function upload(file: Blob | null, fields: Record<string, string> = { period: '2026-11', closingDay: '26' }) {
    const form = new FormData();
    if (file) form.set('file', file, 'fatura.pdf');
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return new Request('http://localhost/api/transactions/import-file', { method: 'POST', body: form });
}

describe('POST /api/transactions/import-file', () => {
    beforeEach(() => {
        mocks.requireCurrentUserId.mockReset().mockResolvedValue('owner-a');
    });

    it('returns the rows and statement read from the PDF', async () => {
        const response = await POST(upload(new Blob([invoice as BlobPart], { type: 'application/pdf' })));
        expect(response.status).toBe(200);
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        const body = await response.json();
        expect(
            body.rows.map((r: { description: string; amountInCents: string }) => [r.description, r.amountInCents]),
        ).toEqual([
            ['Padaria Teste', '1890'],
            ['Estorno de “Loja”', '-500'],
        ]);
        expect(body.statement).toMatchObject({ dueDate: '2026-12-03', readTotalInCents: '1390' });
    });

    it('reads the Porto Seguro spreadsheet', async () => {
        const response = await POST(
            upload(new Blob([portoInvoice() as BlobPart]), { period: '2026-09', closingDay: '27' }),
        );
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body.rows).toHaveLength(3);
        expect(body.statement).toMatchObject({ totalInCents: '103880', readTotalInCents: '103880' });
    });

    it('asks for the password of a protected PDF and never sends it back', async () => {
        const file = () => new Blob([PDF_INVOICES.Itaú('12345') as BlobPart]);
        const fields = { period: '2026-10', closingDay: '3' };
        const locked = await POST(upload(file(), fields));
        expect(locked.status).toBe(422);
        expect(await locked.json()).toMatchObject({ needsPassword: true });

        const wrong = await POST(upload(file(), { ...fields, password: '99999' }));
        expect(JSON.stringify(await wrong.json())).not.toContain('99999');

        const opened = await POST(upload(file(), { ...fields, password: '12345' }));
        expect(opened.status).toBe(200);
        const body = await opened.json();
        expect(body.statement.totalInCents).toBe('120540');
        expect(JSON.stringify(body)).not.toContain('12345');
    });

    it('counts every reading against the limit of the account', async () => {
        vi.mocked(enforceRateLimit).mockRejectedValueOnce(new RateLimitError(30));
        const response = await POST(upload(new Blob([invoice as BlobPart])));
        expect(response.status).toBe(429);
        expect(vi.mocked(enforceRateLimit).mock.lastCall?.slice(1)).toEqual(['owner-a', 'import-file']);
    });

    it('explains files it cannot read', async () => {
        const response = await POST(upload(new Blob(['nome,preco'])));
        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({ error: expect.stringContaining('Não reconheci as colunas') });
        const other = await POST(
            upload(new Blob([buildTextPdf([{ page: 1, x: 50, y: 700, text: 'Extrato' }]) as BlobPart])),
        );
        expect(await other.json()).toEqual({
            error: expect.stringContaining('Não encontrei os lançamentos neste PDF'),
        });
    });

    it('rejects requests without a file or with an invalid target invoice', async () => {
        expect((await POST(upload(null))).status).toBe(400);
        expect(
            (await POST(upload(new Blob([invoice as BlobPart]), { period: '2026-13', closingDay: '26' }))).status,
        ).toBe(400);
        expect(
            (await POST(upload(new Blob([invoice as BlobPart]), { period: '2026-11', closingDay: '0' }))).status,
        ).toBe(400);
    });

    it('requires a signed-in user', async () => {
        mocks.requireCurrentUserId.mockRejectedValue(new UnauthorizedError());
        expect((await POST(upload(new Blob([invoice as BlobPart])))).status).toBe(401);
    });
});
