import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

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

test('imports a Nubank CSV invoice into the card, once', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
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
                closingDay: 3,
                dueDay: 10,
            },
        });

        await page.goto(`/cards/${card.id}/invoices/2026-12`);
        const dialog = page.getByRole('dialog', { name: 'Importar fatura do Nubank' });
        // A click before hydration is lost; retry until the dialog opens.
        await expect(async () => {
            await page.getByRole('button', { name: 'Importar fatura' }).click();
            await expect(dialog).toBeVisible({ timeout: 1000 });
        }).toPass();

        await dialog.getByLabel('Arquivo CSV da fatura').setInputFiles(upload);
        await expect(dialog.getByText('3 novo(s) · 0 já importado(s) · 1 ignorado(s)')).toBeVisible();
        await expect(dialog.getByRole('row', { name: /Livraria, Café E2E/ })).toContainText('R$ 120,00');
        await dialog.getByRole('button', { name: 'Importar 3 lançamentos' }).click();
        await expect(dialog.getByText('3 lançamentos importados.')).toBeVisible();
        await dialog.getByRole('button', { name: 'Fechar' }).click();

        const lines = page.getByRole('region', { name: 'Compras e parcelas da fatura' });
        await expect(lines.getByRole('row', { name: /Padaria E2E/ })).toContainText('Transação do cartão');
        // The installment dated on the purchase lands in this invoice.
        await expect(lines.getByRole('row', { name: /Móveis E2E - Parcela 3\/10/ })).toContainText('15/11/2026');
        expect(await db.transaction.count({ where: { userId, cardId: card.id } })).toBe(3);

        // The same file again: everything is recognized as already imported.
        await page.getByRole('button', { name: 'Importar fatura' }).click();
        await dialog.getByLabel('Arquivo CSV da fatura').setInputFiles(upload);
        await expect(dialog.getByText('0 novo(s) · 3 já importado(s) · 1 ignorado(s)')).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Nada novo para importar' })).toBeDisabled();
        expect(await db.transaction.count({ where: { userId, cardId: card.id } })).toBe(3);
    } finally {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
