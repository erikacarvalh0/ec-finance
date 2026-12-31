import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

test('income actions confirm archive and restore without deleting records', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'Income actions' } });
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
        const income = await db.income.create({
            data: {
                userId,
                type: 'OTHER',
                amountInCents: BigInt(250000),
                description: 'Projeto teste',
                date: new Date('2026-11-01T00:00:00Z'),
            },
        });
        await page.goto('/incomes?month=2026-11');
        await expect(page.getByRole('heading', { name: 'Histórico de entradas' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Entradas arquivadas' })).toHaveCount(0);
        const row = page.getByRole('row').filter({ hasText: 'Projeto teste' });
        await row.getByRole('button', { name: 'Ações de Projeto teste' }).click();
        await page.getByRole('button', { name: 'Editar entrada', exact: true }).click();
        const editDialog = page.getByRole('dialog', { name: 'Editar entrada' });
        await expect(editDialog).toBeVisible();
        // The save button keeps its background on hover (it used to turn transparent, white on white).
        const save = editDialog.locator('button[type="submit"]');
        await save.hover();
        await expect(save).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog', { name: 'Editar entrada' })).toHaveCount(0);
        await row.getByRole('button', { name: 'Ações de Projeto teste' }).click();
        await page.getByRole('button', { name: 'Arquivar entrada', exact: true }).click();
        const archiveDialog = page.getByRole('dialog', { name: 'Deseja arquivar Projeto teste?' });
        await expect(archiveDialog).toBeVisible();
        await expect(archiveDialog.getByText('Você poderá consultar essa entrada', { exact: false })).toBeVisible();
        await archiveDialog.getByRole('button', { name: 'Fechar' }).click();
        await expect(archiveDialog).toHaveCount(0);
        expect((await db.income.findUniqueOrThrow({ where: { id: income.id } })).archivedAt).toBeNull();
        await expect(row).toBeVisible();
        await row.getByRole('button', { name: 'Ações de Projeto teste' }).click();
        await page.getByRole('button', { name: 'Arquivar entrada', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
        await expect(page.getByRole('heading', { name: 'Entradas arquivadas' })).toBeVisible();
        await expect(row).toBeVisible();
        await expect(page.getByRole('link', { name: 'Entradas ativas' })).toHaveCount(0);
        expect((await db.income.findUniqueOrThrow({ where: { id: income.id } })).archivedAt).not.toBeNull();
        await row.getByRole('button', { name: 'Ações de Projeto teste' }).click();
        await page.getByRole('button', { name: 'Restaurar entrada', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
        await expect(page.getByRole('heading', { name: 'Histórico de entradas' })).toBeVisible();
        await expect(row).toBeVisible();
        await expect(page.getByRole('link', { name: 'Entradas arquivadas' })).toHaveCount(0);
        expect((await db.income.findUniqueOrThrow({ where: { id: income.id } })).archivedAt).toBeNull();
    } finally {
        await db.income.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});

test('registers a salary received with a different amount from the incomes page', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    const now = new Date();
    const thisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 5));
    try {
        await db.user.create({ data: { id: userId, name: 'Income settle' } });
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
        const income = await db.income.create({
            data: {
                userId,
                type: 'RECURRING',
                amountInCents: BigInt(480000),
                description: 'Salário E2E',
                date: thisMonth,
            },
        });
        await page.goto('/incomes');
        const total = page.locator('article').filter({ hasText: 'Total do mês' });
        await expect(total).toContainText('4.800,00');

        const row = page.getByRole('row').filter({ hasText: 'Salário E2E' });
        await row.getByRole('button', { name: 'Ações de Salário E2E' }).click();
        await page.getByRole('button', { name: 'Editar recebimento', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Editar recebimento: Salário E2E' });
        const amount = dialog.getByLabel('Valor recebido');
        await amount.fill('');
        await amount.pressSequentially('482000');
        await dialog.getByRole('button', { name: 'Salvar' }).click();

        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(total).toContainText('4.820,00');
        const occurrence = await db.incomeOccurrence.findFirstOrThrow({ where: { incomeId: income.id } });
        expect(occurrence.status).toBe('SETTLED');
        expect(occurrence.actualAmountInCents).toBe(BigInt(482000));
    } finally {
        await db.incomeOccurrence.deleteMany({ where: { userId } });
        await db.income.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});

test('changes the category of several incomes and marks them received from the table', async ({ page, context }) => {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    try {
        await db.user.create({ data: { id: userId, name: 'Income bulk' } });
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
        await db.category.create({ data: { userId, name: 'Freela E2E', type: 'INCOME' } });
        const incomes = await Promise.all(
            ['Projeto A', 'Projeto B'].map((description, index) =>
                db.income.create({
                    data: {
                        userId,
                        type: 'OTHER',
                        amountInCents: BigInt(10000 * (index + 1)),
                        description,
                        date: new Date(Date.UTC(2020, 0, 5 + index)),
                    },
                }),
            ),
        );
        // An income counts as received unless its month says otherwise.
        await db.incomeOccurrence.create({
            data: { userId, incomeId: incomes[1].id, dueMonth: new Date('2020-01-01T00:00:00Z'), status: 'PENDING' },
        });
        await page.goto('/incomes?month=2020-01');
        const table = page.getByRole('region', { name: 'Histórico de entradas' });
        const rowB = table.getByRole('row').filter({ hasText: 'Projeto B' });
        await expect(table.getByRole('row').filter({ hasText: 'Projeto A' })).toContainText('Recebido');
        await expect(rowB).toContainText('Pendente');
        // Oldest first.
        await expect(table.locator('tbody tr').first()).toContainText('Projeto A');
        await table.getByRole('checkbox', { name: 'Selecionar todas as linhas' }).check();
        const bar = page.getByRole('region', { name: 'Ações em lote' });
        await expect(bar.getByText('2 linhas selecionadas')).toBeVisible();
        await bar.getByRole('combobox', { name: 'Categoria' }).click();
        await page.getByRole('option', { name: 'Freela E2E' }).click();
        await bar.getByRole('button', { name: 'Alterar categoria' }).click();
        await expect(page.getByText('Categoria alterada em 2 entradas.')).toBeVisible();
        await expect(table.getByRole('row').filter({ hasText: 'Projeto B' })).toContainText('Freela E2E');

        // Nothing to mark when every checked income is already received.
        const receive = bar.getByRole('button', { name: 'Marcar como recebidas' });
        await table.getByRole('checkbox', { name: 'Selecionar Projeto A' }).check();
        await expect(bar).toBeVisible();
        await expect(receive).toHaveCount(0);
        await table.getByRole('checkbox', { name: 'Selecionar Projeto B' }).check();
        await receive.click();
        await expect(page.getByText('1 entrada marcada como recebida.')).toBeVisible();
        await expect(rowB).toContainText('Recebido');
        const occurrence = await db.incomeOccurrence.findFirstOrThrow({ where: { incomeId: incomes[1].id } });
        expect([occurrence.dueMonth.toISOString().slice(0, 7), occurrence.status]).toEqual(['2020-01', 'SETTLED']);
    } finally {
        await db.incomeOccurrence.deleteMany({ where: { userId } });
        await db.income.deleteMany({ where: { userId } });
        await db.category.deleteMany({ where: { userId } });
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    }
});
