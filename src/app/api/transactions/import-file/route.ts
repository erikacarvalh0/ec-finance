import { requireCurrentUserId } from '@/lib/auth/require-user';
import { prisma } from '@/lib/prisma';
import { enforceRateLimit } from '@/lib/rate-limit';
import { toErrorResponse } from '@/lib/error-response';
import { InvoiceFileError } from '@/modules/transactions/invoice-rows';
import { parseNubankInvoicePdf } from '@/modules/transactions/nubank-pdf';
import { extractPdfText, MAX_PDF_BYTES } from '@/modules/transactions/pdf-text';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Reads a Nubank invoice PDF into import rows for the preview. The file is
 * parsed in memory and discarded: nothing is stored, and the rows still go
 * through `/api/transactions/import-preview` and `/api/transactions/import`.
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
            !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(period) ||
            !Number.isInteger(closingDay) ||
            closingDay < 1 ||
            closingDay > 31
        ) {
            return Response.json({ error: 'Envie o PDF da fatura.' }, { status: 400 });
        }
        if (file.size > MAX_PDF_BYTES) return Response.json({ error: 'O arquivo passa de 2 MB.' }, { status: 422 });

        const items = await extractPdfText(new Uint8Array(await file.arrayBuffer()));
        return Response.json(parseNubankInvoicePdf(items, { period, closingDay }), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        if (error instanceof InvoiceFileError) return Response.json({ error: error.message }, { status: 422 });
        return toErrorResponse(error);
    }
}
