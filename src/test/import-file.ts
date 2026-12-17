import { hasInvoiceHeader, parseCsv, parseInvoiceTable } from '@/modules/transactions/invoice-table';

const textOf = (file: Blob) =>
    new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(file);
    });

/** A `fetch` that answers the reading of a CSV as the server does, and leaves the other requests to `rest`. */
export function withFileReader(rest: (...args: never[]) => unknown) {
    return async (url: string, init: RequestInit) => {
        if (url !== '/api/transactions/import-file') return (rest as (...args: unknown[]) => unknown)(url, init);
        const form = init.body as FormData;
        const rows = parseCsv(await textOf(form.get('file') as File), ',');
        try {
            if (!hasInvoiceHeader(rows)) throw new Error('Não reconheci as colunas.');
            const target = { period: String(form.get('period')), closingDay: Number(form.get('closingDay')) };
            const invoice = parseInvoiceTable([rows], target);
            return { ok: true, status: 200, json: async () => invoice };
        } catch (error) {
            return { ok: false, status: 422, json: async () => ({ error: (error as Error).message }) };
        }
    };
}
