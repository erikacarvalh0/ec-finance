import { getDocumentProxy } from 'unpdf';
import { InvoiceFileError } from './invoice-rows';
import type { PdfTextItem } from './nubank-pdf';

export const MAX_PDF_BYTES = 2 * 1024 * 1024;
const MAX_PAGES = 40;

/**
 * Extracts positioned text from a PDF in memory (nothing is written to disk).
 * The bundled PDF.js build does not evaluate code from the file and font
 * loading is off: only the text layer is read.
 */
export async function extractPdfText(bytes: Uint8Array): Promise<PdfTextItem[]> {
    if (bytes.byteLength > MAX_PDF_BYTES) throw new InvoiceFileError('O arquivo passa de 2 MB.');
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-')
        throw new InvoiceFileError('O arquivo não é um PDF.');
    let document: Awaited<ReturnType<typeof getDocumentProxy>>;
    try {
        document = await getDocumentProxy(bytes, { disableFontFace: true, verbosity: 0 });
    } catch {
        throw new InvoiceFileError('Não foi possível abrir o PDF. Se ele tiver senha, baixe uma versão sem senha.');
    }
    try {
        if (document.numPages > MAX_PAGES) throw new InvoiceFileError(`O PDF tem mais de ${MAX_PAGES} páginas.`);
        const items: PdfTextItem[] = [];
        for (let page = 1; page <= document.numPages; page++) {
            const content = await (await document.getPage(page)).getTextContent();
            for (const item of content.items) {
                if ('str' in item && item.str.trim())
                    items.push({ page, x: item.transform[4], y: item.transform[5], text: item.str });
            }
        }
        if (items.length === 0)
            throw new InvoiceFileError('O PDF não tem texto para ler (pode ser uma imagem escaneada).');
        return items;
    } finally {
        await document.cleanup();
    }
}
