'use client';

import { Button } from '@/components/ecds-v1/compat';

/**
 * "Exportar PDF": the browser's print dialog, which saves as PDF. The print
 * styles give the page its letterhead and take the menu and buttons away.
 */
export function PdfButton({ fileName }: { fileName: string }) {
    function print() {
        // Browsers suggest the page's title as the file's name.
        const title = document.title;
        window.addEventListener('afterprint', () => (document.title = title), { once: true });
        document.title = fileName;
        window.print();
    }
    return (
        <Button type="button" onClick={print}>
            Exportar PDF
        </Button>
    );
}
