import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test } from '@playwright/test';

const databaseUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';

test('a goal linked to an investment follows its balance, split between goals', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E Goal investments', onboardedAt: new Date() } });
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
    try {
        const investment = await db.investment.create({ data: { userId, name: 'CDB Meta' } });
        await db.investmentSnapshot.create({
            data: {
                investmentId: investment.id,
                userId,
                amountInCents: BigInt(1000000),
                recordedAt: new Date('2026-12-01T00:00:00Z'),
            },
        });
        const trip = await db.financialGoal.create({
            data: { userId, name: 'Viagem E2E', targetInCents: BigInt(2000000), savedInCents: BigInt(30000) },
        });
        await db.financialGoalInvestment.create({ data: { goalId: trip.id, investmentId: investment.id, userId } });
        await db.financialGoal.create({
            data: { userId, name: 'Carro E2E', targetInCents: BigInt(4000000), savedInCents: BigInt(20000) },
        });

        await page.goto('/goals');
        const goals = page.getByRole('region', { name: 'Metas' });
        const tripRow = goals.getByRole('row').filter({ hasText: 'Viagem E2E' });
        const carRow = goals.getByRole('row').filter({ hasText: 'Carro E2E' });
        await expect(tripRow).toContainText(/R\$\s10\.000,00/);
        await expect(tripRow).toContainText('1 investimento');
        await expect(carRow).toContainText(/R\$\s200,00/);

        // Linking the same investment to the second goal splits it in two.
        await goals.getByRole('button', { name: 'Ações de Carro E2E' }).click();
        await page.getByRole('button', { name: 'Ligar investimentos' }).click();
        const dialog = page.getByRole('dialog', { name: 'Ligar investimentos' });
        await dialog.getByRole('checkbox', { name: /CDB Meta/ }).check();
        await dialog.getByRole('button', { name: 'Salvar' }).click();
        await expect(page.getByText('Investimentos ligados. O valor reservado segue os saldos deles.')).toBeVisible();
        await expect(carRow).toContainText(/R\$\s5\.000,00/);
        await expect(tripRow).toContainText(/R\$\s5\.000,00/);

        // A linked goal takes no movements by hand; its details list the investment.
        await goals.getByRole('button', { name: 'Ações de Carro E2E' }).click();
        await expect(page.getByRole('button', { name: 'Registrar movimentação' })).toHaveCount(0);
        await page.getByRole('button', { name: 'Ver detalhes' }).click();
        await expect(
            page.getByRole('dialog', { name: 'Carro E2E' }).getByRole('row').filter({ hasText: 'CDB Meta' }),
        ).toContainText('1 outra meta');
    } finally {
        await db.user.delete({ where: { id: userId } });
        await db.$disconnect();
    }
});

test('a new goal registers its first investment and starts linked to it', async ({ page, context }) => {
    const db = new PrismaClient({ datasourceUrl: databaseUrl });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    await db.user.create({ data: { id: userId, name: 'E2E New goal', onboardedAt: new Date() } });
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
    try {
        await page.goto('/goals');
        const goal = page.getByRole('dialog', { name: 'Nova meta' });
        // A click before hydration is lost; retry until the dialog opens.
        await expect(async () => {
            await page.getByRole('button', { name: 'Nova meta' }).first().click();
            await expect(goal).toBeVisible({ timeout: 1000 });
        }).toPass();
        await goal.getByLabel('Nome da meta').fill('Viagem nova');
        await goal.getByLabel('Valor-alvo').pressSequentially('2000000');

        await goal.getByRole('switch', { name: 'Ligar investimentos' }).click();
        await goal.getByRole('button', { name: 'Cadastrar investimento' }).click();
        const investment = page.getByRole('dialog', { name: 'Novo investimento' });
        await investment.getByLabel('Descrição').fill('CDB da viagem');
        await investment.getByLabel('Valor aplicado').pressSequentially('500000');
        await investment.getByRole('combobox', { name: /Tipo/ }).click();
        await page.getByRole('option').first().click();
        await investment.getByRole('button', { name: 'Cadastrar investimento' }).click();
        await expect(investment).toHaveCount(0);

        // Back to the goal as it was, with the new investment already checked.
        await expect(goal.getByRole('checkbox', { name: /CDB da viagem/ })).toBeChecked();
        await expect(goal.getByLabel('Nome da meta')).toHaveValue('Viagem nova');
        await expect(goal.getByLabel('Valor já reservado')).toHaveCount(0);
        await goal.getByRole('button', { name: 'Criar meta' }).click();
        await expect(goal).toHaveCount(0);

        const row = page.getByRole('region', { name: 'Metas' }).getByRole('row').filter({ hasText: 'Viagem nova' });
        await expect(row).toContainText(/R\$\s5\.000,00/);
        await expect(row).toContainText('1 investimento');
        await expect(row).toContainText('25%');
        expect(await db.financialGoalInvestment.count({ where: { userId } })).toBe(1);
    } finally {
        await db.user.delete({ where: { id: userId } });
        await db.$disconnect();
    }
});
