// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { buildTextPdf } from '@/test/pdf';
import { InvoiceFileError } from './invoice-rows';
import { extractPdfText } from './pdf-text';

describe('extractPdfText', () => {
    it('returns the positioned text of every page', async () => {
        const pdf = buildTextPdf([
            { page: 1, x: 50, y: 732, text: 'TRANSAÇÕES' },
            { page: 2, x: 172, y: 639, text: '•••• 1111' },
            { page: 2, x: 214, y: 639, text: 'Padaria (centro)' },
        ]);
        const items = await extractPdfText(pdf);
        expect(items.map(({ page, x, y, text }) => ({ page, x: Math.round(x), y: Math.round(y), text }))).toEqual([
            { page: 1, x: 50, y: 732, text: 'TRANSAÇÕES' },
            { page: 2, x: 172, y: 639, text: '•••• 1111' },
            { page: 2, x: 214, y: 639, text: 'Padaria (centro)' },
        ]);
    });

    it('rejects files that are not readable PDFs', async () => {
        await expect(extractPdfText(new TextEncoder().encode('date,title,amount'))).rejects.toThrow(
            'O arquivo não é um PDF.',
        );
        await expect(extractPdfText(new TextEncoder().encode('%PDF-1.4 broken'))).rejects.toThrow(InvoiceFileError);
        await expect(extractPdfText(buildTextPdf([]))).rejects.toThrow('não tem texto');
        await expect(extractPdfText(new Uint8Array(2 * 1024 * 1024 + 1))).rejects.toThrow('2 MB');
    });
});
