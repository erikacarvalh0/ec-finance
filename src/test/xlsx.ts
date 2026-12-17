import { deflateRawSync } from 'node:zlib';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A zip with the given text files (checksums are left as zero: the reader does not use them). */
export function buildZip(files: Record<string, string>): Uint8Array {
    const locals: Buffer[] = [];
    const entries: Buffer[] = [];
    let offset = 0;
    for (const [name, text] of Object.entries(files)) {
        const content = Buffer.from(text);
        const data = deflateRawSync(content);
        const common = Buffer.alloc(26);
        common.writeUInt16LE(20, 0);
        common.writeUInt16LE(8, 4);
        common.writeUInt32LE(data.length, 14);
        common.writeUInt32LE(content.length, 18);
        common.writeUInt16LE(Buffer.byteLength(name), 22);
        const local = Buffer.concat([Buffer.from('PK\x03\x04'), common, Buffer.from(name), data]);
        const tail = Buffer.alloc(14);
        tail.writeUInt32LE(offset, 10);
        entries.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), common, tail, Buffer.from(name)]));
        locals.push(local);
        offset += local.length;
    }
    const directory = Buffer.concat(entries);
    const end = Buffer.alloc(22);
    end.write('PK\x05\x06', 'latin1');
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

/**
 * Builds a minimal .xlsx for tests, so invoice readers can be exercised with
 * invented data instead of real statements. Each sheet is a list of rows, cells
 * from column A on.
 */
export function buildXlsx(sheets: string[][][]): Uint8Array {
    return buildZip(
        Object.fromEntries(
            sheets.map((rows, index) => [
                `xl/worksheets/sheet${index + 1}.xml`,
                `<worksheet><sheetData>${rows
                    .map(
                        (cells, row) =>
                            `<row r="${row + 1}">${cells
                                .map(
                                    (text, column) =>
                                        `<c r="${String.fromCharCode(65 + column)}${row + 1}" t="inlineStr"><is><t>${escape(text)}</t></is></c>`,
                                )
                                .join('')}</row>`,
                    )
                    .join('')}</sheetData></worksheet>`,
            ]),
        ),
    );
}

/** An invented Porto Seguro invoice of September 2026: two cards, a refund and the previous payment. */
export const portoInvoice = () =>
    buildXlsx([
        [
            ['', '', 'Crédito', 'Débito', 'Total', 'Cartão'],
            ['Pessoa Teste', '', '', '', '', '1111'],
            ['10/06', 'SEGURO TESTE        PA/04             BZ', ' ', '39.90'],
            ['28/08', 'PAGAMENTO', '150.00', ' '],
            ['TOTAL', '', '0.00', '39.90', '39.90'],
            ['Pessoa Teste', '', '', '', '', '2222'],
            ['05/09', 'PADARIA & CIA*Loja     SAO PAULO     BR', ' ', '1,018.90'],
            ['12/09', 'LIVRARIA TESTE         CURITIBA      BR', '20.00', ' '],
            ['TOTAL', '', '20.00', '1,018.90', '998.90'],
        ],
        [
            ['', '', 'Crédito', 'Débito', 'Total', 'Cartão'],
            ['Pessoa Teste', '', '', '', '', '1111'],
            ['TOTAL', '', '0.00', '0.00', '0.00'],
        ],
    ]);
