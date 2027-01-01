import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/*
 * Add forms show the new item in their list from what the form itself
 * receives (see src/components/live-list), not from a page refresh. To prove
 * it, these tests hold the RSC requests a `router.refresh()` makes without
 * ever answering them, like the stuck refreshes seen in production. (Aborting
 * them instead makes Next fall back to a full page load.)
 */

const datasourceUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';
const db = new PrismaClient({ datasourceUrl });
const users: string[] = [];

test.afterAll(async () => {
    for (const id of users) await db.user.delete({ where: { id } }).catch(() => undefined);
    await db.$disconnect();
});

async function signIn(context: BrowserContext) {
    const userId = randomUUID();
    const sessionToken = randomUUID();
    users.push(userId);
    await db.user.create({ data: { id: userId, name: 'Live lists' } });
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
    return userId;
}

/** Holds page refreshes (RSC GETs) forever, keeping Server Actions and API calls. */
async function blockRefreshes(page: Page) {
    let blocked = 0;
    await page.route('**/*', (route) => {
        const headers = route.request().headers();
        if (
            route.request().method() === 'GET' &&
            headers.rsc === '1' &&
            !headers['next-action'] &&
            !headers['next-router-prefetch']
        ) {
            blocked += 1;
            return; // never answered
        }
        return route.continue();
    });
    return () => blocked;
}

const today = () => new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

test('income: the new entry shows up in the history', async ({ page, context }) => {
    await signIn(context);
    await page.goto('/incomes');
    await blockRefreshes(page);
    await page
        .getByRole('button', { name: /nova entrada/i })
        .first()
        .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Descrição').fill('Salário ao vivo');
    await dialog.getByLabel('Valor', { exact: true }).fill('3500,00');
    await dialog.getByLabel('Data', { exact: true }).fill(today());
    await dialog.getByRole('combobox', { name: 'Tipo' }).click();
    await page.getByRole('option', { name: 'Recorrente' }).click();
    await dialog.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Salário' }).click();
    await dialog.getByRole('button', { name: 'Salvar entrada' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Salário ao vivo' })).toHaveCount(1);
});

test('investment: new investment, valuation and movement show up', async ({ page, context }) => {
    const userId = await signIn(context);
    await page.goto('/investments');
    await blockRefreshes(page);
    await page.getByRole('button', { name: 'Novo investimento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Novo investimento' });
    await dialog.getByLabel('Descrição').fill('CDB ao vivo');
    await dialog.getByLabel('Valor aplicado', { exact: true }).fill('100000');
    await dialog.getByRole('combobox', { name: 'Tipo' }).click();
    await page.getByRole('option', { name: 'Renda Fixa' }).click();
    await dialog.getByRole('button', { name: 'Cadastrar investimento' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'CDB ao vivo' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: 'CDB ao vivo' })).toContainText(/R\$\s1\.000,00/);

    const investment = await db.investment.create({
        data: {
            userId,
            name: 'Tesouro ao vivo',
            snapshots: { create: { amountInCents: BigInt(50000), recordedAt: new Date('2026-01-10T00:00:00Z') } },
        },
    });
    await page.goto(`/investments/${investment.id}`);
    await blockRefreshes(page);
    const balances = page.getByRole('region', { name: 'Saldos registrados' });
    await page.getByRole('button', { name: 'Atualizar saldo' }).first().click();
    const snapshotDialog = page.getByRole('dialog', { name: 'Atualizar saldo' });
    await snapshotDialog.getByLabel('Saldo', { exact: true }).fill('61234');
    await snapshotDialog.getByLabel('Data do saldo').fill('15/02/2026');
    await snapshotDialog.getByRole('button', { name: 'Registrar saldo' }).click();
    await expect(balances.locator('tbody tr')).toHaveCount(2);
    await expect(balances.locator('tbody tr').first()).toContainText(/R\$\s612,34/);

    await page.getByRole('button', { name: 'Registrar movimentação' }).first().click();
    const cashflowDialog = page.getByRole('dialog', { name: 'Registrar movimentação' });
    await cashflowDialog.getByLabel('Valor', { exact: true }).fill('7500');
    await cashflowDialog.getByRole('button', { name: 'Registrar movimentação' }).click();
    await expect(page.getByRole('region', { name: 'Aportes e resgates' }).locator('tbody tr')).toHaveText([
        /Aporte\s*R\$\s75,00/,
    ]);
});

test('card: the new card shows up in the list', async ({ page, context }) => {
    await signIn(context);
    await page.goto('/cards');
    const blocked = await blockRefreshes(page);
    await page.getByRole('button', { name: 'Novo cartão' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nome do cartão').fill('Cartão ao vivo');
    await dialog.getByRole('combobox', { name: 'Dia do fechamento' }).click();
    await page.getByRole('option', { name: '5', exact: true }).click();
    await dialog.getByRole('combobox', { name: 'Dia do vencimento' }).click();
    await page.getByRole('option', { name: '12', exact: true }).click();
    await dialog.getByRole('button', { name: 'Cadastrar cartão' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Cartão ao vivo' })).toHaveCount(1);
    expect(blocked()).toBeGreaterThan(0);
});

test('goals: the new goal and its movement show up', async ({ page, context }) => {
    await signIn(context);
    await page.goto('/goals');
    await blockRefreshes(page);
    await expect(page.getByText('Nenhuma meta cadastrada.')).toBeVisible();
    await page.getByRole('button', { name: 'Nova meta' }).first().click();
    const goalDialog = page.getByRole('dialog', { name: 'Nova meta' });
    await goalDialog.getByLabel('Nome da meta').fill('Viagem ao vivo');
    await goalDialog.getByLabel('Valor-alvo').pressSequentially('150000');
    await goalDialog.getByRole('button', { name: 'Criar meta' }).click();
    const goals = page.getByRole('region', { name: 'Metas' });
    await expect(goals.getByRole('row').filter({ hasText: 'Viagem ao vivo' })).toBeVisible();
    await expect(page.getByText('Nenhuma meta cadastrada.')).toHaveCount(0);

    await goals.getByRole('button', { name: 'Ações de Viagem ao vivo' }).click();
    await page.getByRole('button', { name: 'Registrar movimentação' }).click();
    const movementDialog = page.getByRole('dialog', { name: 'Registrar movimentação' });
    await movementDialog.getByLabel('Valor', { exact: true }).pressSequentially('9990');
    await movementDialog.getByRole('button', { name: 'Registrar' }).click();
    await expect(movementDialog).toHaveCount(0);

    // The history is in the goal's details.
    await goals.getByRole('button', { name: 'Ações de Viagem ao vivo' }).click();
    await page.getByRole('button', { name: 'Ver detalhes' }).click();
    await expect(
        page
            .getByRole('dialog', { name: 'Viagem ao vivo' })
            .getByRole('region', { name: 'Movimentações da meta' })
            .getByRole('row')
            .filter({ hasText: 'Aporte' }),
    ).toContainText(/R\$\s99,90/);
});

test('budgets: the new category shows up in the table', async ({ page, context }) => {
    await signIn(context);
    await page.goto('/budgets');
    const blocked = await blockRefreshes(page);
    await page.getByRole('button', { name: 'Nova categoria' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Nova categoria' });
    await dialog.getByLabel('Nome da categoria').fill('Pets ao vivo');
    await dialog.getByRole('button', { name: 'Criar categoria' }).click();
    await expect(page.getByText('Categoria criada.')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'Pets ao vivo' })).toHaveCount(1);
    expect(blocked()).toBeGreaterThan(0);
});

test('a refresh that never shows up reloads the page', async ({ page, context }) => {
    const userId = await signIn(context);
    await db.income.create({
        data: {
            userId,
            type: 'OTHER',
            amountInCents: BigInt(250000),
            description: 'Projeto parado',
            date: new Date('2026-11-01T00:00:00Z'),
        },
    });
    await page.goto('/incomes?month=2026-11');
    await page.waitForLoadState('networkidle');
    const blocked = await blockRefreshes(page);
    let loads = 0;
    page.on('load', () => {
        loads += 1;
    });
    await page
        .getByRole('row')
        .filter({ hasText: 'Projeto parado' })
        .getByRole('button', { name: 'Ações de Projeto parado' })
        .click();
    await page.getByRole('button', { name: 'Arquivar entrada', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
    // The refresh is held, so only the watchdog's reload can bring the archived view.
    await expect(page.getByRole('heading', { name: 'Entradas arquivadas' })).toBeVisible({ timeout: 8000 });
    expect(blocked()).toBeGreaterThan(0);
    // The heading can show up before the reloaded page finishes loading.
    await expect.poll(() => loads).toBe(1);
});

test('expense: an edit replaces the row and archiving removes it', async ({ page, context }) => {
    const userId = await signIn(context);
    const date = new Date(
        `${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())}T00:00:00Z`,
    );
    await db.expense.create({
        data: {
            userId,
            description: 'Feira antiga',
            amountInCents: BigInt(1500),
            paymentMethod: 'PIX',
            type: 'VARIABLE',
            date,
        },
    });
    await db.expense.create({
        data: {
            userId,
            description: 'Padaria',
            amountInCents: BigInt(900),
            paymentMethod: 'PIX',
            type: 'VARIABLE',
            date,
        },
    });
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');
    await blockRefreshes(page);

    await page.getByRole('button', { name: 'Ações de Feira antiga' }).click();
    await page.getByRole('button', { name: 'Editar despesa', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Descrição').fill('Feira editada');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'Feira editada' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: 'Feira antiga' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Ações de Padaria' }).click();
    await page.getByRole('button', { name: 'Arquivar despesa', exact: true }).click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: /arquivar|confirmar/i })
        .last()
        .click();
    await expect(page.getByRole('row').filter({ hasText: 'Padaria' })).toHaveCount(0);
});
