// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { buildTextPdf } from '@/test/pdf';
import { InvoiceFileError } from './invoice-rows';
import { extractPdfText, InvoicePasswordError } from './pdf-text';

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
    });

    it('opens a protected PDF only with its password', async () => {
        const items = [{ page: 1, x: 50, y: 700, text: 'Fatura' }];
        const open = (password?: string) => extractPdfText(buildTextPdf(items, '12345'), password);
        await expect(open()).rejects.toThrow(InvoicePasswordError);
        await expect(open('99999')).rejects.toThrow('A senha não abre este PDF');
        expect((await open('12345')).map((item) => item.text)).toEqual(['Fatura']);
    });

    it('refuses a PDF with far more text than an invoice', async () => {
        const items = Array.from({ length: 50_001 }, (_, index) => ({
            page: 1,
            x: index % 500,
            y: index % 700,
            text: 'a',
        }));
        await expect(extractPdfText(buildTextPdf(items))).rejects.toThrow('texto demais');
    });
});
