import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test, type BrowserContext } from '@playwright/test';
import { PDF_INVOICES } from '../src/test/invoices';
import { buildTextPdf } from '../src/test/pdf';
import { portoInvoice } from '../src/test/xlsx';

// Invented invoice in the Nubank CSV shape. Closing day 3: the 2026-12 invoice
// covers purchases from 2026-11-04 to 2026-12-03.
const csv = [
    'date,title,amount',
    '2026-11-05,Padaria E2E,18.90',
    '2026-11-10,"Livraria, Café E2E",120.00',
    '2026-09-15,Móveis E2E - Parcela 3/10,250.00',
    '2026-11-20,Pagamento recebido,-500.00',
].join('\n');
const upload = { name: 'nubank-2026-12.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

/** A signed-in user with one manual card; `cleanup` deletes everything. */
async function signedInWithCard(context: BrowserContext, closingDay: number, dueDay: number) {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E Card import' } });
    await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });
    await context.addCookies([
        {
            name: 'authjs.session-token',
            value: sessionToken,
            url: 'http://127.0.0.1:3100',
            httpOnly: true,
            sameSite: 'Lax',
        },
    ]);
    const connection = await db.bankConnection.create({
        data: { userId, provider: 'manual', externalItemId: randomUUID() },
    });
    const card = await db.creditCard.create({
        data: {
            userId,
            connectionId: connection.id,
            externalAccountId: `manual:${randomUUID()}`,
            name: 'Nubank E2E',
            closingDay,
            dueDay,
        },
    });
    const count = () => db.expense.count({ where: { userId, cardId: card.id, source: 'IMPORTED' } });
    /** A one-off purchase on the card, typed by hand. */
    const addPurchase = (date: string, cents: number) =>
        db.expense.create({
            data: {
                userId,
                cardId: card.id,
                description: 'Compra E2E',
                amountInCents: BigInt(cents),
                paymentMethod: 'CREDIT',
                type: 'VARIABLE',
                date: new Date(`${date}T00:00:00Z`),
            },
        });
    const cleanup = async () => {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    };
    return { cardId: card.id, count, cleanup, addPurchase };
}

test('imports a Nubank CSV invoice into the card, once', async ({ page, context }) => {
    const { cardId, count, cleanup } = await signedInWithCard(context, 3, 10);
    try {
        await page.goto(`/cards/${cardId}/invoices/2026-12`);
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        // A click before hydration is lost; retry until the dialog opens.
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();

        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await expect(dialog.getByText('3 novo(s) · 0 já importado(s) · 0 ignorado(s)')).toBeVisible();
        // The payment in the file is of November's invoice, which has no purchases here.
        await expect(dialog.getByText(/A fatura de novembro de 2026 foi paga/)).toBeVisible();
        await expect(dialog.getByRole('row', { name: /Livraria, Café E2E/ })).toContainText('R$ 120,00');
        // Suggested categories: one the user has, and one the import creates.
        await expect(dialog.getByRole('row', { name: /Padaria E2E/ })).toContainText('Alimentação');
        await expect(dialog.getByText(/Serão criadas: Compras\./)).toBeVisible();
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect(page.getByText('3 lançamentos importados.')).toBeVisible();
        await dialog.getByRole('button', { name: 'Fechar' }).click();

        const lines = page.getByRole('region', { name: 'Compras e parcelas da fatura' });
        await expect(lines.getByRole('row', { name: /Padaria E2E/ })).toContainText('Importada');
        // The installment dated on the purchase lands in this invoice.
        const furniture = page.getByRole('row', { name: /Móveis E2E - Parcela 3\/10/ });
        await expect(furniture).toContainText('15/11/2026');
        await expect(furniture.getByRole('cell', { name: '3/10', exact: true })).toBeVisible();
        expect(await count()).toBe(3);

        // The same file again: everything is recognized as already imported.
        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await expect(dialog.getByText('0 novo(s) · 3 já importado(s) · 0 ignorado(s)')).toBeVisible();
        await dialog.getByRole('checkbox', { name: /Avisar nas despesas desse mês/ }).uncheck();
        await expect(dialog.getByRole('button', { name: 'Nada novo para importar' })).toBeDisabled();
        expect(await count()).toBe(3);

        // On the expenses page they count in December, the invoice's month (it closes on Dec 3), tagged as imported.
        // They can be edited and categorized like any expense, but are paid with the invoice
        // (no "pay" action of their own).
        await page.goto('/expenses?month=2026-12');
        await expect(furniture.getByRole('cell', { name: '3/10', exact: true })).toBeVisible();
        const padaria = page.getByRole('row', { name: /Padaria E2E/ });
        await expect(padaria).toContainText('Importada');
        await expect(padaria).toContainText('Alimentação');
        // The due date leads; the purchase's own date has its own column, and a note explains why.
        // Cell 0 is the selection checkbox.
        await expect(padaria.getByRole('cell').nth(1)).toHaveText('10/12/2026');
        await expect(padaria.getByRole('cell').nth(2)).toHaveText('05/11/2026');
        await expect(page.getByRole('note')).toContainText('Compras no cartão contam no mês da fatura');
        await padaria.getByRole('button', { name: 'Ações de Padaria E2E' }).click();
        await expect(page.getByRole('button', { name: 'Editar despesa', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Marcar como paga', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Editar despesa', exact: true }).click();
        const edit = page.getByRole('dialog');
        await edit.getByLabel('Descrição').fill('Padaria do bairro E2E');
        await edit.getByRole('button', { name: 'Salvar alterações' }).click();
        await expect(page.getByRole('row', { name: /Padaria do bairro E2E/ })).toContainText('Importada');
        // Importing the file again keeps the edit.
        await page.goto(`/cards/${cardId}/invoices/2026-12`);
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await expect(dialog.getByText('0 novo(s) · 3 já importado(s) · 0 ignorado(s)')).toBeVisible();
        await dialog.getByRole('button', { name: 'Fechar' }).click();
        await expect(lines.getByRole('row', { name: /Padaria do bairro E2E/ })).toBeVisible();
    } finally {
        await cleanup();
    }
});

// Invented invoice laid out like the Nubank PDF: cycle 27 OCT–26 NOV, due 03 DEC.
const pdfLine = (y: number, cells: [number, string][]) =>
    cells.map(([x, text]) => ({ page: 1, x, y: x === 123 ? y + 1 : y, text }));
const invoicePdf = buildTextPdf([
    ...pdfLine(782, [[325, 'FATURA 03 DEZ 2026']]),
    ...pdfLine(734, [[130, 'DE 27 OUT A 26 NOV']]),
    ...pdfLine(732, [[50, 'TRANSAÇÕES']]),
    ...pdfLine(639, [
        [123, '27 OUT'],
        [172, '•••• 1111'],
        [214, 'Sofá E2E - Parcela 3/10'],
        [501, 'R$ 250,00'],
    ]),
    ...pdfLine(617, [
        [123, '05 NOV'],
        [172, '•••• 1111'],
        [214, 'Padaria PDF E2E'],
        [503, 'R$ 18,90'],
    ]),
    ...pdfLine(595, [
        [123, '20 NOV'],
        [185, 'Estorno de “Loja E2E”'],
        [498, '-R$ 35,50'],
    ]),
    ...pdfLine(400, [
        [140, 'Total a pagar'],
        [452, 'R$ 233,40'],
    ]),
    ...pdfLine(152, [
        [119, 'Pagamentos'],
        [485, '-R$ 900,00'],
    ]),
    ...pdfLine(125, [
        [185, 'Pagamento em 28 OUT'],
        [484, '-R$ 900,00'],
    ]),
]);
const pdfUpload = { name: 'Nubank_2026-12-03.pdf', mimeType: 'application/pdf', buffer: Buffer.from(invoicePdf) };

test('imports a Nubank PDF invoice with its refund, checked against the total', async ({ page, context }) => {
    const { cardId, count, cleanup } = await signedInWithCard(context, 26, 3);
    try {
        await page.goto(`/cards/${cardId}/invoices/2026-11`);
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();

        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(pdfUpload);
        await expect(dialog.getByText('Conferido: os lançamentos somam R$ 233,40, o total da fatura.')).toBeVisible();
        await expect(dialog.getByText('3 novo(s) · 0 já importado(s) · 0 ignorado(s)')).toBeVisible();
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect(page.getByText('3 lançamentos importados.')).toBeVisible();
        await dialog.getByRole('button', { name: 'Fechar' }).click();

        const credits = page
            .locator('dl > div')
            .filter({ has: page.getByText('Créditos e estornos importados', { exact: true }) });
        await expect(credits.locator('dd')).toHaveText(/^R\$\s35,50$/);
        const lines = page.getByRole('region', { name: 'Compras e parcelas da fatura' });
        await expect(lines.getByRole('row', { name: /Sofá E2E - Parcela 3\/10/ })).toContainText('27/10/2026');
        expect(await count()).toBe(3);

        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(pdfUpload);
        await expect(dialog.getByText('0 novo(s) · 3 já importado(s) · 0 ignorado(s)')).toBeVisible();
        expect(await count()).toBe(3);

        // The November invoice (closes Nov 26, due Dec 3) counts in November's balance by default.
        await page.goto('/expenses?month=2026-11');
        const padaria = page.getByRole('row', { name: /Padaria PDF E2E/ });
        await expect(padaria.getByRole('cell').nth(1)).toHaveText('03/12/2026');
        await page.goto('/expenses?month=2026-12');
        await expect(page.getByRole('row', { name: /Padaria PDF E2E/ })).toHaveCount(0);
    } finally {
        await cleanup();
    }
});

test('imports an invoice from the "Nova despesa" dialog', async ({ page, context }) => {
    const { count, cleanup } = await signedInWithCard(context, 3, 10);
    try {
        await page.goto('/expenses');
        const dialog = page.getByRole('dialog', { name: 'Nova despesa' });
        await expect(async () => {
            await page.getByRole('button', { name: 'Nova despesa' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();

        await dialog.getByRole('switch', { name: 'Importar fatura' }).click();
        await expect(dialog.getByLabel('Descrição')).toBeHidden();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await expect(dialog.getByText(/^3 novo\(s\)/)).toBeVisible();
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();

        await expect(dialog).toBeHidden();
        await expect(page.getByText('3 lançamentos importados.')).toBeVisible();
        expect(await count()).toBe(3);
    } finally {
        await cleanup();
    }
});

test('imports a Porto Seguro spreadsheet, checked against the total, once', async ({ page, context }) => {
    const { cardId, count, cleanup } = await signedInWithCard(context, 27, 5);
    try {
        const file = {
            name: 'Fatura_Porto_Seguro_2026-09-30.xlsx',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            buffer: Buffer.from(portoInvoice()),
        };
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        await page.goto(`/cards/${cardId}/invoices/2026-09`);
        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(file);
        await expect(dialog.getByText(/Conferido: os lançamentos somam R\$\s1\.038,80/)).toBeVisible();
        await expect(dialog.getByRole('row', { name: /SEGURO TESTE - Parcela 4/ })).toContainText('10/06/2026');
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect.poll(count).toBe(3);

        await page.goto(`/cards/${cardId}/invoices/2026-09`);
        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(file);
        await expect(dialog.getByText(/0 novo\(s\) · 3 já importado\(s\)/)).toBeVisible();
    } finally {
        await cleanup();
    }
});

test('imports the protected PDF of another bank with its password', async ({ page, context }) => {
    const { cardId, count, cleanup } = await signedInWithCard(context, 3, 10);
    try {
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        await page.goto(`/cards/${cardId}/invoices/2026-10`);
        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles({
            name: 'fatura.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from(PDF_INVOICES.Itaú('12345')),
        });
        await expect(dialog.getByText(/Este PDF tem senha/)).toBeVisible();
        await dialog.getByLabel('Senha do PDF', { exact: true }).fill('12345');
        await dialog.getByRole('button', { name: 'Abrir fatura' }).click();
        await expect(dialog.getByText(/Conferido: os lançamentos somam R\$\s1\.205,40/)).toBeVisible();
        await dialog.getByRole('button', { name: 'Importar 6 lançamentos' }).click();
        await expect.poll(count).toBe(6);
    } finally {
        await cleanup();
    }
});

test('marks the previous invoice as paid from the payment printed in the next one', async ({ page, context }) => {
    const { cardId, cleanup, addPurchase } = await signedInWithCard(context, 3, 10);
    try {
        await addPurchase('2026-10-20', 50000);
        await page.goto(`/cards/${cardId}/invoices/2026-12`);
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await expect(dialog.getByRole('checkbox', { name: /Marcar a fatura de novembro de 2026/ })).toBeChecked();
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect(page.getByText(/Fatura de novembro de 2026 marcada como paga\./)).toBeVisible();

        await page.goto(`/cards/${cardId}/invoices/2026-11`);
        await expect(page.getByText('Status: Quitada')).toBeVisible();
    } finally {
        await cleanup();
    }
});

test('records only the total of a paid invoice that was not imported', async ({ page, context }) => {
    const { cardId, cleanup } = await signedInWithCard(context, 3, 10);
    try {
        await page.goto(`/cards/${cardId}/invoices/2026-12`);
        const dialog = page.getByRole('dialog', { name: 'Importar fatura' });
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();
        await dialog.getByLabel('Arquivo da fatura (PDF, XLSX, CSV ou OFX)').setInputFiles(upload);
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect(page.getByText(/O aviso aparece em Despesas e em Cartões, em novembro de 2026\./)).toBeVisible();

        const notice = page.getByRole('note').filter({ hasText: 'Vimos que a fatura de novembro de 2026' });
        await page.goto('/?month=2026-11');
        await expect(notice).toContainText('R$ 500,00 em 20/11/2026');
        await page.goto('/expenses?month=2026-11');
        await expect(async () => {
            await notice.getByRole('button', { name: 'Importar fatura' }).click({ timeout: 1000 });
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();
        await dialog.getByRole('button', { name: 'Fechar' }).click();
        await page.goto('/cards?month=2026-11');
        await expect(async () => {
            await notice.getByRole('button', { name: 'Registrar só o total' }).click({ timeout: 1000 });
            await expect(notice).toBeHidden({ timeout: 3000 });
        }).toPass();
        const row = page.getByRole('region', { name: 'Faturas' }).getByRole('row', { name: /Nubank E2E/ });
        await expect(row).toContainText('Quitada');
        await expect(row).toContainText('R$ 500,00');
    } finally {
        await cleanup();
    }
});
