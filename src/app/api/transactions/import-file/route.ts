import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { enforceRateLimit } from '@/lib/rate-limit';
import { toErrorResponse } from '@/lib/error-response';
import { InvoiceFileError } from '@/modules/transactions/invoice-rows';
import { InvoicePasswordError } from '@/modules/transactions/pdf-text';
import { MAX_INVOICE_BYTES, readInvoice } from '@/modules/transactions/read-invoice';
import { isPeriod } from '@/lib/period';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Reads an invoice from any bank (PDF, Excel, CSV or OFX) into import rows for
 * the preview. The file and the password of a protected PDF are used in memory
 * and discarded: neither is stored or logged, and the rows still go through
 * `/api/transactions/import-preview` and `/api/transactions/import`.
 */
export async function POST(request: Request) {
    try {
        await enforceRateLimit(prisma, await requireCurrentUserId(), 'import-file');
        const form = await request.formData().catch(() => null);
        const file = form?.get('file');
        const period = String(form?.get('period') ?? '');
        const closingDay = Number(form?.get('closingDay'));
        if (
            !(file instanceof File) ||
            !isPeriod(period) ||
            !Number.isInteger(closingDay) ||
            closingDay < 1 ||
            closingDay > 31
        ) {
            return Response.json({ error: 'Envie o arquivo da fatura.' }, { status: 400 });
        }
        if (file.size > MAX_INVOICE_BYTES) return Response.json({ error: 'O arquivo passa de 2 MB.' }, { status: 422 });

        const password = form?.get('password');
        const invoice = await readInvoice(
            new Uint8Array(await file.arrayBuffer()),
            { period, closingDay },
            { fileName: file.name, password: typeof password === 'string' ? password.slice(0, 128) : '' },
        );
        return Response.json(invoice, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
        if (error instanceof InvoicePasswordError)
            return Response.json({ error: error.message, needsPassword: true }, { status: 422 });
        if (error instanceof InvoiceFileError) return Response.json({ error: error.message }, { status: 422 });
        return toErrorResponse(error);
    }
}
