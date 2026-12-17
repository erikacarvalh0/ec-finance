import { inflateRawSync } from 'node:zlib';
import { InvoiceFileError } from './invoice-rows';

export const MAX_XLSX_BYTES = 2 * 1024 * 1024;
/** Limits on what the file unpacks to: a small zip can hold gigabytes. */
const MAX_PART_BYTES = 4 * 1024 * 1024;
const MAX_SHEETS = 10;
const MAX_COLUMNS = 50;

/** .xlsx files are zips. */
export const isZip = (bytes: Uint8Array) =>
    bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

const unreadable = () => new InvoiceFileError('Não foi possível abrir a planilha.');

/** The zip's files by name, unpacked only when read. */
function openZip(bytes: Uint8Array) {
    const zip = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (end < 0) throw unreadable();
    const files = new Map<string, () => string>();
    let at = zip.readUInt32LE(end + 16);
    for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
        if (zip.readUInt32LE(at) !== 0x02014b50) throw unreadable();
        const method = zip.readUInt16LE(at + 10);
        const size = zip.readUInt32LE(at + 20);
        const nameLength = zip.readUInt16LE(at + 28);
        const header = zip.readUInt32LE(at + 42);
        files.set(zip.toString('utf8', at + 46, at + 46 + nameLength), () => {
            const start = header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28);
            const data = zip.subarray(start, start + size);
            if (method !== 0 && method !== 8) throw unreadable();
            return (method === 0 ? data : inflateRawSync(data, { maxOutputLength: MAX_PART_BYTES })).toString('utf8');
        });
        at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    }
    return files;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text: string) =>
    text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,4}));/gi, (whole, decimal, hex, name) => {
        if (name) return ENTITIES[name] ?? whole;
        const code = decimal ? Number(decimal) : parseInt(hex, 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    });

/** Walks the XML once, so a malformed file cannot make it slow. Tag names come without their prefix. */
function walk(xml: string, visit: (tag: string, attributes: string, text: string) => void) {
    for (const piece of xml.split('<')) {
        const close = piece.indexOf('>');
        if (close < 0) continue;
        const tag = piece.slice(0, close);
        const space = tag.search(/[\s/]/);
        const name = tag.startsWith('/') ? tag : space < 0 ? tag : tag.slice(0, space);
        visit(name.replace(/^(\/?)\w+:/, '$1'), tag.slice(name.length), decode(piece.slice(close + 1)));
    }
}

function readSharedStrings(xml: string) {
    const strings: string[] = [];
    walk(xml, (tag, _attributes, text) => {
        if (tag === 'si') strings.push('');
        else if (tag === 't' && strings.length) strings[strings.length - 1] += text;
    });
    return strings;
}

/** "A" → 0, "AB" → 27; -1 past the columns an invoice can have. */
function columnIndex(letters: string) {
    const index = [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
    return index < MAX_COLUMNS ? index : -1;
}

/** Numbers are stored with rounding noise (39.869999999999997). */
const numeric = (text: string) => (/^-?[\d.]+(E-?\d+)?$/i.test(text) ? String(Number(Number(text).toFixed(2))) : text);

function readSheet(xml: string, shared: string[]) {
    const rows: string[][] = [];
    let column = -1;
    let type = '';
    walk(xml, (tag, attributes, text) => {
        if (tag === 'row') rows.push([]);
        else if (tag === 'c') {
            column = columnIndex(/\sr="([A-Z]{1,3})\d/.exec(attributes)?.[1] ?? '');
            type = /\st="(\w{1,10})"/.exec(attributes)?.[1] ?? '';
        } else if ((tag === 'v' || tag === 't') && column >= 0 && rows.length) {
            const value =
                tag === 't' || (type && type !== 'n' && type !== 's')
                    ? text
                    : type === 's'
                      ? (shared[Number(text)] ?? '')
                      : numeric(text);
            const cells = rows[rows.length - 1];
            while (cells.length <= column) cells.push('');
            cells[column] += value;
        }
    });
    return rows;
}

/**
 * Reads the text of every sheet of an .xlsx (rows of cells) in memory (nothing is written to
 * disk). Formulas, macros and links are never evaluated: only stored values.
 */
export function readXlsx(bytes: Uint8Array): string[][][] {
    if (bytes.byteLength > MAX_XLSX_BYTES) throw new InvoiceFileError('O arquivo passa de 2 MB.');
    try {
        const files = openZip(bytes);
        const sheets = [...files.keys()].filter((name) => /^xl\/worksheets\/[^/]+\.xml$/.test(name)).sort();
        if (sheets.length === 0 || sheets.length > MAX_SHEETS) throw unreadable();
        const shared = readSharedStrings(files.get('xl/sharedStrings.xml')?.() ?? '');
        return sheets.map((name) => readSheet(files.get(name)!(), shared));
    } catch (error) {
        // A truncated or oversized file fails inside Buffer or zlib.
        throw error instanceof InvoiceFileError ? error : unreadable();
    }
}
