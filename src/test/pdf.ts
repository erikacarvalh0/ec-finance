/**
 * Builds a minimal text-only PDF (Helvetica, WinAnsi) for tests, so invoice
 * readers can be exercised with invented data instead of real statements.
 * Each item is drawn at (x, y) on its page, with y growing upwards.
 */
export function buildTextPdf(items: { page: number; x: number; y: number; text: string }[]): Uint8Array {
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
        const stream = items
            .filter((item) => item.page === page)
            .map((item) => `BT /F1 9 Tf ${item.x} ${item.y} Td (${encode(item.text)}) Tj ET`)
            .join('\n');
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
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new Uint8Array([...pdf].map((char) => char.charCodeAt(0)));
}
