import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test as base } from '@playwright/test';

// Keep fixture writes on the same disposable database as playwright.config.ts.
const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

const test = base.extend<{ seed: { prisma: PrismaClient; investmentId: string } }>({
    seed: async ({ context }, use) => {
        const prisma = new PrismaClient({ datasourceUrl: databaseUrl });
        const userId = randomUUID();
        const sessionToken = randomUUID();

        try {
            await prisma.user.create({ data: { id: userId } });
            await prisma.session.create({
                data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) },
            });
            await context.addCookies([
                {
                    name: 'authjs.session-token',
                    value: sessionToken,
                    url: 'http://127.0.0.1:3100',
                    httpOnly: true,
                    sameSite: 'Lax',
                },
            ]);
            // Recorded a month ago: saved assumptions must keep working on later days.
            const recordedAt = new Date(Date.now() - 30 * 86400000);
            recordedAt.setUTCHours(0, 0, 0, 0);
            const investment = await prisma.investment.create({
                data: {
                    userId,
                    name: 'CDB projeção',
                    snapshots: { create: { amountInCents: BigInt(100000), recordedAt } },
                },
            });
            await use({ prisma, investmentId: investment.id });
        } finally {
            await prisma.user.deleteMany({ where: { id: userId } });
            await prisma.$disconnect();
        }
    },
});

test('projects an investment from assumptions saved against an earlier balance', async ({ page, seed }) => {
    await page.goto('/investments');
    const panel = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: 'Projeção de ganhos e perdas' }) });
    await expect(panel.getByText('Projeção de 0 de 1 investimentos.', { exact: false })).toBeVisible();

    await panel.getByRole('button', { name: 'Editar premissas' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar premissas' });
    // Defaults come from the latest recorded balance.
    await expect(dialog.getByLabel(/^Saldo na referência/)).toHaveValue(/^(R\$ )?1\.000,00$/);
    // The fields below keep the same distance from "Investimento" as the rows of the form have.
    const gap = () =>
        dialog.locator('form').evaluate((form) => {
            const picker = form.closest('dialog')!.querySelector('.input-container')!;
            return Math.round(form.getBoundingClientRect().top - picker.getBoundingClientRect().bottom);
        });
    await expect.poll(gap).toBe(24);
    // The rate is required: the field says so, and there is nothing to save yet.
    const rate = dialog.getByLabel('Taxa esperada (%)');
    await rate.focus();
    await rate.blur();
    await expect(dialog.getByRole('button', { name: 'Salvar premissas' })).toBeDisabled();
    await rate.fill('-100');
    await expect(dialog.getByText('Informe um valor maior que -100 e até 10.000.')).toBeVisible();
    await rate.fill('');
    await rate.pressSequentially('125');
    await expect(rate).toHaveValue('125%');
    await rate.press('Backspace');
    await expect(rate).toHaveValue('12%');
    await dialog.getByRole('button', { name: 'Adicionar movimentação' }).click();
    await dialog.getByRole('button', { name: 'Remover movimentação 1' }).click();
    await dialog.getByRole('button', { name: 'Salvar premissas' }).click();
    // Saving closes the dialog and redraws the projection with the new rate (IV-05).
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Premissas salvas. A projeção foi atualizada.')).toBeVisible();
    await expect(panel.getByText('Projeção de 1 de 1 investimentos.', { exact: false })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Patrimônio projetado' })).toBeVisible();
    const projected = panel.getByRole('region', { name: 'Indicadores da projeção' });
    const at12 = await projected.textContent();

    await panel.getByRole('button', { name: 'Editar premissas' }).click();
    await dialog.getByLabel('Taxa esperada (%)').fill('30');
    await dialog.getByRole('button', { name: 'Salvar premissas' }).click();
    await expect(dialog).toBeHidden();
    await expect(projected).not.toHaveText(at12 ?? '');

    // Still projected after a reload: the reference date is in the past.
    await page.reload();
    await expect(panel.getByText('Projeção de 1 de 1 investimentos.', { exact: false })).toBeVisible();
    const stored = await seed.prisma.investmentProjectionAssumption.findFirstOrThrow({
        where: { investmentId: seed.investmentId },
    });
    expect(stored.scenario).toBe('BASE');
    expect(stored.assumptions).toMatchObject({ initialBalanceInCents: '100000', expectedRate: 30 });
});

test('investment dialogs opened from the table keep the form layout', async ({ page, seed }) => {
    const investment = await seed.prisma.investment.findUniqueOrThrow({ where: { id: seed.investmentId } });
    await page.goto('/investments');
    await expect(async () => {
        await page.getByRole('button', { name: `Ações de ${investment.name}` }).click();
        await page.getByRole('button', { name: 'Registrar movimentação', exact: true }).last().click({ timeout: 1000 });
    }).toPass();
    const dialog = page.getByRole('dialog', { name: 'Registrar movimentação' });
    // Rendered inside the end-aligned "Ações" cell, it must not inherit its alignment.
    await expect(dialog.locator('.dialog__body')).toHaveCSS('text-align', 'start');
});

test('an investment registered on the page can be projected without reloading', async ({ page, seed }) => {
    await seed.prisma.investment.delete({ where: { id: seed.investmentId } });
    await page.goto('/investments');
    const edit = page.getByRole('button', { name: 'Editar premissas' });
    await expect(edit).toBeDisabled();

    await page.getByRole('button', { name: 'Novo investimento' }).click();
    const form = page.getByRole('dialog', { name: 'Novo investimento' });
    await form.getByRole('textbox', { name: 'Descrição' }).fill('Caixinha');
    await form.getByRole('textbox', { name: 'Valor aplicado' }).pressSequentially('1000000');
    await form.getByRole('combobox', { name: 'Tipo' }).click();
    await page.getByRole('option', { name: 'Renda Fixa' }).click();
    await form.getByRole('button', { name: 'Cadastrar investimento' }).click();
    await expect(form).toBeHidden();

    await edit.click();
    const dialog = page.getByRole('dialog', { name: 'Editar premissas' });
    await expect(dialog.getByRole('combobox', { name: 'Investimento' })).toHaveValue('Caixinha');
    await expect(dialog.getByLabel(/^Saldo na referência/)).toHaveValue(/^(R\$ )?10\.000,00$/);
    await dialog.getByLabel('Taxa esperada (%)').fill('12');
    await dialog.getByRole('button', { name: 'Salvar premissas' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Projeção de 1 de 1 investimentos.', { exact: false })).toBeVisible();
});
