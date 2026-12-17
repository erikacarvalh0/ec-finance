import { getDocumentProxy } from 'unpdf';
import { InvoiceFileError } from './invoice-rows';
import type { PdfTextItem } from './pdf-lines';

const MAX_PAGES = 40;
/** A real invoice has a few thousand pieces of text; a crafted file could have millions. */
const MAX_ITEMS = 50_000;
const MAX_ITEM_LENGTH = 1000;

/** The PDF is encrypted: the user has to type its password (often digits of their CPF). */
export class InvoicePasswordError extends InvoiceFileError {}

/**
 * Extracts positioned text from a PDF in memory (nothing is written to disk).
 * The bundled PDF.js build does not evaluate code from the file and font
 * loading is off: only the text layer is read.
 */
export async function extractPdfText(bytes: Uint8Array, password = ''): Promise<PdfTextItem[]> {
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-')
        throw new InvoiceFileError('O arquivo não é um PDF.');
    let document: Awaited<ReturnType<typeof getDocumentProxy>>;
    try {
        document = await getDocumentProxy(bytes, {
            disableFontFace: true,
            verbosity: 0,
            ...(password ? { password } : {}),
        });
    } catch (error) {
        if ((error as Error)?.name === 'PasswordException')
            throw new InvoicePasswordError(
                password
                    ? 'A senha não abre este PDF. Confira e tente de novo.'
                    : 'Este PDF tem senha. Digite a senha para abrir: em geral são números do seu CPF, e o e-mail da fatura diz quais.',
            );
        throw new InvoiceFileError('Não foi possível abrir o PDF.');
    }
    try {
        if (document.numPages > MAX_PAGES) throw new InvoiceFileError(`O PDF tem mais de ${MAX_PAGES} páginas.`);
        const items: PdfTextItem[] = [];
        for (let page = 1; page <= document.numPages; page++) {
            const content = await (await document.getPage(page)).getTextContent();
            if (items.length + content.items.length > MAX_ITEMS)
                throw new InvoiceFileError('O PDF tem texto demais para ser uma fatura.');
            for (const item of content.items) {
                if ('str' in item && item.str.trim())
                    items.push({
                        page,
                        x: item.transform[4],
                        y: item.transform[5],
                        width: item.width,
                        text: item.str.slice(0, MAX_ITEM_LENGTH),
                    });
            }
        }
        if (items.length === 0)
            throw new InvoiceFileError(
                'Este PDF não tem texto para ler: parece uma imagem escaneada. Baixe o PDF original no app ou no site do banco, ou use o arquivo em CSV, Excel (XLSX) ou OFX.',
            );
        return items;
    } finally {
        await document.cleanup();
    }
}
