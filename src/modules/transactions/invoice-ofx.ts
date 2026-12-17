import { describe, parsePrintedDate, resolveDate, signed, splitInstallment } from './invoice-fields';
import { createRowCollector, InvoiceFileError, MAX_IMPORT_ROWS, parseAmount, type ParsedInvoice } from './invoice-rows';
import { purchasesPositive } from './invoice-table';

/**
 * Reads an invoice in OFX, the format of financial programs. Purchases are
 * negative there. Older files leave the tags open ("<TRNAMT>-50.00").
 */
export function parseInvoiceOfx(text: string, target: { period: string; closingDay: number }): ParsedInvoice {
    const blocks = text.split(/<STMTTRN>/i).slice(1);
    if (blocks.length === 0) throw new InvoiceFileError('O arquivo OFX não tem lançamentos.');
    if (blocks.length > MAX_IMPORT_ROWS)
        throw new InvoiceFileError(
            `O arquivo tem ${blocks.length} lançamentos; o limite é ${MAX_IMPORT_ROWS} por importação.`,
        );
    const collector = createRowCollector({ ...target, source: 'fatura' });
    const charges = blocks.flatMap((block, index) => {
        const field = (tag: string) =>
            new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block)?.[1].replace(/&amp;/g, '&').trim() ?? '';
        const { store, installment } = splitInstallment((field('MEMO') || field('NAME')).slice(0, 500));
        const day = /^(\d{4})(\d{2})(\d{2})/.exec(field('DTPOSTED'));
        const printed = day && parsePrintedDate(`${day[1]}-${day[2]}-${day[3]}`);
        const date = printed && resolveDate(printed, 1, target.period);
        const cents = parseAmount(field('TRNAMT'));
        const description = describe(store, installment);
        if (store && date && cents !== null) return [{ line: index + 1, date, description, cents }];
        collector.skip(index + 1, store, 'Linha inválida: data, descrição ou valor.');
        return [];
    });
    for (const { line, date, description, cents } of purchasesPositive(charges))
        collector.add(line, date, description, signed(description, cents));
    return collector.result();
}
