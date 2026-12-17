import { createHash } from 'node:crypto';

/**
 * Builds a minimal text-only PDF (Helvetica, WinAnsi) for tests, so invoice
 * readers can be exercised with invented data instead of real statements.
 * Each item is drawn at (x, y) on its page, with y growing upwards. With a
 * `password`, the file only opens with it (the 40-bit RC4 of the PDF standard).
 */
export function buildTextPdf(
    items: { page: number; x: number; y: number; text: string }[],
    password?: string,
): Uint8Array {
    const lock = password === undefined ? null : encryption(password);
    const pageCount = Math.max(1, ...items.map((item) => item.page));
    const encode = (text: string) =>
        [...text]
            .map((char) => {
                const code = char === '•' ? 0x95 : char === '“' ? 0x93 : char === '”' ? 0x94 : char.charCodeAt(0);
                if (code > 0xff) throw new Error(`No WinAnsi glyph for ${char}`);
                if (char === '(' || char === ')' || char === '\\') return '\\' + char;
                return code < 0x20 || code > 0x7e ? '\\' + code.toString(8).padStart(3, '0') : char;
            })
            .join('');
    const objects: string[] = [];
    const add = (body: string) => objects.push(body) && objects.length;
    const catalog = add(''); // filled below, once the page tree id is known
    const pages = add('');
    const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const kids: number[] = [];
    for (let page = 1; page <= pageCount; page++) {
        const plainStream = items
            .filter((item) => item.page === page)
            .map((item) => `BT /F1 9 Tf ${item.x} ${item.y} Td (${encode(item.text)}) Tj ET`)
            .join('\n');
        // The object about to be added: its number is part of the key.
        const stream = lock ? lock.encrypt(plainStream, objects.length + 1) : plainStream;
        const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        kids.push(
            add(
                `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`,
            ),
        );
    }
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pages} 0 R >>`;
    objects[pages - 1] = `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(' ')}] /Count ${kids.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offsets = objects.map((body, index) => {
        const offset = pdf.length;
        pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
        return offset;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R${lock ? ` ${lock.trailer}` : ''} >>\nstartxref\n${xref}\n%%EOF\n`;
    return new Uint8Array([...pdf].map((char) => char.charCodeAt(0)));
}

const PADDING = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
const md5 = (...parts: Buffer[]) => createHash('md5').update(Buffer.concat(parts)).digest();

function rc4(key: Buffer, data: Buffer) {
    const state = Array.from({ length: 256 }, (_, index) => index);
    for (let i = 0, j = 0; i < 256; i++) {
        j = (j + state[i] + key[i % key.length]) & 255;
        [state[i], state[j]] = [state[j], state[i]];
    }
    let i = 0;
    let j = 0;
    return Buffer.from(
        data.map((byte) => {
            i = (i + 1) & 255;
            j = (j + state[i]) & 255;
            [state[i], state[j]] = [state[j], state[i]];
            return byte ^ state[(state[i] + state[j]) & 255];
        }),
    );
}

/** The standard security handler, revision 2. */
function encryption(password: string) {
    const padded = Buffer.concat([Buffer.from(password, 'latin1'), PADDING]).subarray(0, 32);
    const id = Buffer.alloc(16, 1);
    const permissions = Buffer.from([0xfc, 0xff, 0xff, 0xff]);
    const owner = rc4(md5(padded).subarray(0, 5), padded);
    const key = md5(padded, owner, permissions, id).subarray(0, 5);
    const user = rc4(key, PADDING);
    return {
        trailer: `/ID [<${id.toString('hex')}> <${id.toString('hex')}>] /Encrypt << /Filter /Standard /V 1 /R 2 /O <${owner.toString('hex')}> /U <${user.toString('hex')}> /P -4 >>`,
        encrypt: (text: string, object: number) => {
            const salt = Buffer.from([object & 255, (object >> 8) & 255, 0, 0, 0]);
            return rc4(md5(key, salt).subarray(0, 10), Buffer.from(text, 'latin1')).toString('latin1');
        },
    };
}
