import { InvoiceFileError, type InvoiceStatement, type ParsedInvoice } from './invoice-rows';
import { parseInvoiceOfx } from './invoice-ofx';
import { parseInvoicePdf } from './invoice-pdf';
import { hasInvoiceHeader, parseCsv, parseInvoiceTable } from './invoice-table';
import { isNubankInvoice, parseNubankInvoicePdf } from './nubank-pdf';
import { extractPdfText } from './pdf-text';
import { isZip, readXlsx } from './xlsx';

export const MAX_INVOICE_BYTES = 2 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((byte, at) => bytes[at] === byte);
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d];
/** The binary format of Excel before 2007. */
const XLS = [0xd0, 0xcf, 0x11, 0xe0];

/** Brazilian banks still export text in Windows' old encoding. */
function decodeText(bytes: Uint8Array) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
        return new TextDecoder('windows-1252').decode(bytes);
    }
}

/**
 * Reads a credit card invoice from any bank into import rows. The format comes
 * from the contents, not from the name or the bank: PDF, Excel, CSV or OFX.
 * Everything happens in memory.
 */
export async function readInvoice(
    bytes: Uint8Array,
    target: { period: string; closingDay: number },
    { fileName = '', password = '' } = {},
): Promise<ParsedInvoice & { statement?: InvoiceStatement }> {
    if (bytes.byteLength > MAX_INVOICE_BYTES) throw new InvoiceFileError('O arquivo passa de 2 MB.');
    if (startsWith(bytes, PDF)) {
        const items = await extractPdfText(bytes, password);
        return isNubankInvoice(items) ? parseNubankInvoicePdf(items, target) : parseInvoicePdf(items, target, fileName);
    }
    if (isZip(bytes)) return parseInvoiceTable(readXlsx(bytes), target, fileName);
    if (startsWith(bytes, XLS))
        throw new InvoiceFileError(
            'Planilhas .xls antigas não podem ser lidas. Salve como .xlsx ou CSV e tente de novo.',
        );

    const text = decodeText(bytes);
    if (text.includes('\0')) throw new InvoiceFileError('Não reconheci o arquivo. Envie PDF, XLSX, CSV ou OFX.');
    if (/<OFX>|OFXHEADER/i.test(text.slice(0, 2000))) return parseInvoiceOfx(text, target);
    const tables = [';', ',', '\t'].map((separator) => parseCsv(text, separator));
    return parseInvoiceTable([tables.find(hasInvoiceHeader) ?? tables[0]], target, fileName);
}
