/** A piece of text on a PDF page; `y` grows upwards (PDF user space). */
export type PdfTextItem = { page: number; x: number; y: number; text: string; width?: number };

// Items whose baselines differ by up to this much are on the same line: some
// layouts set the date about one point above the rest of its row.
const SAME_LINE = 3;
/** No printed line comes near this; it keeps a crafted file from taking long to read. */
const MAX_WORDS = 300;

/** Groups positioned text into lines, top to bottom, items left to right. */
export function toLines(items: PdfTextItem[]) {
    const lines: { page: number; y: number; items: PdfTextItem[] }[] = [];
    const sorted = items.filter((item) => item.text.trim()).sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
    for (const item of sorted) {
        const line = lines.at(-1);
        if (line && line.page === item.page && line.y - item.y <= SAME_LINE) line.items.push(item);
        else lines.push({ page: item.page, y: item.y, items: [item] });
    }
    lines.forEach((line) => line.items.sort((a, b) => a.x - b.x));
    return lines;
}

/** A word and where it starts and ends on its line. */
export type Word = { text: string; x: number; right: number };
export type WordLine = { page: number; y: number; words: Word[] };

/**
 * The same lines, word by word. PDFs cut text anywhere: a whole row in one
 * piece, or a word in several. Positions inside a piece are estimated from its
 * width.
 */
export function toWordLines(items: PdfTextItem[]): WordLine[] {
    return toLines(items).map(({ page, y, items: pieces }) => {
        const words: Word[] = [];
        let open = false;
        for (const { text, x, width = text.length * 5 } of pieces) {
            const letter = width / text.length;
            const last = words.at(-1);
            for (const match of text.normalize('NFC').matchAll(/\S+/g)) {
                const start = x + match.index * letter;
                const right = start + match[0].length * letter;
                if (open && last && match.index === 0 && Math.abs(x - last.right) < letter * 0.3) {
                    last.text += match[0];
                    last.right = right;
                } else words.push({ text: match[0], x: start, right });
            }
            open = !/\s$/.test(text);
        }
        return { page, y, words: words.slice(0, MAX_WORDS) };
    });
}
