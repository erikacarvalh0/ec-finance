import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';

/**
 * Every page at phone, tablet and small laptop widths (the `mobile`, `tablet`
 * and `laptop` projects of playwright.config.ts): nothing may be wider than
 * the screen. Wide tables scroll inside their own card.
 */

const month = new Date().toISOString().slice(0, 7);
const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
const LONG = 'Supermercado e padaria do bairro com um nome bem comprido';

/** A signed-in user with something on every page, long names and large amounts included. */
async function signedInWithData(context: BrowserContext) {
    const db = new PrismaClient({
        datasourceUrl: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
    });
    const userId = randomUUID();
    const sessionToken = randomUUID();
    const cleanup = async () => {
        await db.user.deleteMany({ where: { id: userId } });
        await db.$disconnect();
    };
    try {
        await db.user.create({
            data: { id: userId, name: 'E2E Responsive', onboardedAt: new Date(), categoriesInitializedAt: new Date() },
        });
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
            data: { userId, provider: 'manual', externalItemId: userId },
        });
        const card = await db.creditCard.create({
            data: {
                userId,
                connectionId: connection.id,
                externalAccountId: `manual:${userId}`,
                name: 'Cartão de crédito internacional',
                closingDay: 28,
                dueDay: 5,
                creditLimitInCents: BigInt(5000000),
            },
        });
        const [food, home] = await Promise.all(
            ['Alimentação e mercado', 'Moradia'].map((name) =>
                db.category.create({ data: { userId, name, type: 'EXPENSE', color: '#16C6A2' } }),
            ),
        );
        await db.expense.createMany({
            data: Array.from({ length: 30 }, (_, index) => ({
                userId,
                description: index % 3 ? `${LONG} ${index}` : `Aluguel ${index}`,
                amountInCents: BigInt(12345678 + index),
                paymentMethod: index % 3 ? ('CREDIT' as const) : ('PIX' as const),
                type: index % 3 ? ('VARIABLE' as const) : ('FIXED' as const),
                cardId: index % 3 ? card.id : null,
                categoryId: index % 2 ? food.id : home.id,
                date: today,
            })),
        });
        await db.income.createMany({
            data: Array.from({ length: 12 }, (_, index) => ({
                userId,
                description: `Salário da empresa com nome comprido ${index}`,
                amountInCents: BigInt(123456789),
                type: index % 2 ? ('OTHER' as const) : ('RECURRING' as const),
                date: today,
            })),
        });
        await db.categoryBudget.create({
            data: { userId, categoryId: food.id, period: month, limitInCents: BigInt(100000000) },
        });
        await db.financialGoal.create({
            data: {
                userId,
                name: 'Entrada do apartamento na cidade nova',
                targetInCents: BigInt(2000000000),
                savedInCents: BigInt(250000000),
                deadline: new Date('2030-12-01T00:00:00Z'),
            },
        });
        const investment = await db.investment.create({
            data: {
                userId,
                name: 'Tesouro IPCA+ 2045 com juros semestrais',
                type: 'Renda fixa',
                institution: 'Corretora de Valores Mobiliários',
                appliedAt: new Date(Date.UTC(today.getUTCFullYear() - 1, 0, 5)),
            },
        });
        await db.investmentSnapshot.createMany({
            data: [4, 2, 0].map((monthsAgo, index) => ({
                userId,
                investmentId: investment.id,
                amountInCents: BigInt(1000000000 + index * 50000000),
                recordedAt: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, 1)),
            })),
        });
        return { cardId: card.id, investmentId: investment.id, cleanup };
    } catch (error) {
        await cleanup();
        throw error;
    }
}

/**
 * What sticks out of the screen: the page's own sideways scroll, and elements
 * past the right edge that no container of their own scrolls or clips.
 */
async function overflow(page: Page) {
    return page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        const contained = (element: Element) => {
            for (let at = element.parentElement; at && at !== document.body; at = at.parentElement)
                if (getComputedStyle(at).overflowX !== 'visible')
                    return at.getBoundingClientRect().right <= clientWidth + 1;
            return false;
        };
        const outside = [...document.body.querySelectorAll('*')].filter((element) => {
            const box = element.getBoundingClientRect();
            return (
                box.width > 1 &&
                box.height > 1 &&
                box.right > clientWidth + 1 &&
                box.left < clientWidth &&
                element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
                !contained(element)
            );
        });
        return {
            page: Math.max(0, scrollWidth - clientWidth),
            elements: outside
                .slice(0, 5)
                .map(
                    (element) =>
                        `<${element.tagName.toLowerCase()} class="${element.getAttribute('class') ?? ''}"> until ${Math.round(element.getBoundingClientRect().right)}px: ${(element.textContent ?? '').trim().slice(0, 40)}`,
                ),
        };
    });
}
const FITS = { page: 0, elements: [] };

/** The fields of a card that cover one another. */
const overlaps = (card: Locator) =>
    card.getByRole('cell').evaluateAll((cells) => {
        const boxes = cells.map((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            return range.getBoundingClientRect();
        });
        return boxes.flatMap((a, i) =>
            boxes
                .slice(i + 1)
                .flatMap((b, j) =>
                    a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
                        ? [`${cells[i].textContent} / ${cells[i + 1 + j].textContent}`]
                        : [],
                ),
        );
    });

/** Text under 11px and buttons under 40px: hard to read, hard to hit with a finger. */
const tooSmall = (page: Page, root = 'body') =>
    page.evaluate((root) => {
        const all = [...document.querySelectorAll(`${root} *`)].filter(
            (element) =>
                element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
                element.getBoundingClientRect().width > 1,
        );
        const name = (element: Element) => (element.getAttribute('aria-label') || element.textContent || '').trim();
        const text = all.flatMap((element) => {
            if (![...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim())) return [];
            // A chart's text is as large as its viewBox is drawn.
            const scale = (element as SVGElement).ownerSVGElement?.getScreenCTM()?.a ?? 1;
            const size = parseFloat(getComputedStyle(element).fontSize) * scale;
            return size < 10.9 ? [`${size.toFixed(1)}px text: ${name(element).slice(0, 30)}`] : [];
        });
        const buttons = all.flatMap((element) => {
            // The arrow of a select is decoration: its whole field opens the list.
            if (!element.matches('button') || element.matches('.input__btn-select')) return [];
            const { width, height } = element.getBoundingClientRect();
            return Math.min(width, height) < 39.5
                ? [`${Math.round(width)}x${Math.round(height)} button: ${name(element).slice(0, 30)}`]
                : [];
        });
        return [...new Set([...text, ...buttons])];
    }, root);

for (const path of ['/welcome', '/sign-in', '/privacy', '/terms'])
    test(`${path} fits the screen`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole('heading').first()).toBeVisible();
        await expect.poll(() => overflow(page)).toEqual(FITS);
    });

test('every signed-in page fits the screen', async ({ page, context }) => {
    test.slow();
    const { cardId, investmentId, cleanup } = await signedInWithData(context);
    try {
        for (const path of [
            '/',
            `/expenses?month=${month}`,
            `/incomes?month=${month}`,
            '/investments',
            `/investments/${investmentId}`,
            '/forecast',
            '/cards',
            `/cards/${cardId}/invoices/${month}`,
            `/budgets?month=${month}`,
            '/goals',
            '/reports',
            '/settings',
            '/page-that-does-not-exist',
        ])
            await test.step(path, async () => {
                await page.goto(path);
                await expect(page.getByRole('heading').first()).toBeVisible();
                await expect.soft.poll(() => overflow(page), { message: path, timeout: 4000 }).toEqual(FITS);
                if (test.info().project.name !== 'laptop')
                    await expect.soft.poll(() => tooSmall(page), { message: path, timeout: 4000 }).toEqual([]);
            });
    } finally {
        await cleanup();
    }
});

test('the phone menu shows its button, opens and leads to another page', async ({ page, context }) => {
    test.skip(test.info().project.name !== 'mobile', 'Wider screens have the menu always open.');
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto('/settings');
        // As wide as the card: the name used to show only its first letter.
        const width = async (label: string) =>
            (await page.getByLabel(label, { exact: true }).boundingBox())?.width ?? 0;
        await expect.poll(() => width('E-mail')).toBeGreaterThan(200);
        await expect.poll(() => width('Nome')).toBe(await width('E-mail'));

        const button = page.locator('.header__nav-icon');
        // Its lines show without a mouse over them.
        await expect(button.locator('.header__hamburguer')).toHaveCSS('width', '25px');
        await button.tap();
        const link = page.getByRole('banner').getByText('Despesas', { exact: true });
        await expect(link).toBeInViewport({ ratio: 1 });
        await link.tap();
        await expect(page).toHaveURL(/\/expenses/);
        await expect(page.getByRole('heading', { name: 'Despesas', exact: true })).toBeVisible();
        await expect(link).not.toBeInViewport();
    } finally {
        await cleanup();
    }
});

test('expenses are cards on small screens, with every field and action at hand', async ({ page, context }) => {
    test.skip(test.info().project.name === 'laptop', 'Laptops have the table.');
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto(`/expenses?month=${month}`);
        const card = page
            .getByRole('row')
            .filter({ hasText: `${LONG} 1` })
            .first();
        await card.scrollIntoViewIfNeeded();
        for (const text of [`${LONG} 1`, /R\$\s123\.456,79/, 'Alimentação e mercado', 'Pendente'])
            await expect(card.getByText(text).first()).toBeInViewport({ ratio: 1 });
        await expect(page.getByText('Mais informações')).toHaveCount(0);
        expect(await overlaps(card)).toEqual([]);

        await card.getByRole('checkbox').tap();
        await expect(page.getByText('1 linha selecionada')).toBeVisible();
        await page.getByText('Selecionar todas', { exact: true }).tap();
        await expect(page.getByText('30 linhas selecionadas')).toBeVisible();

        await card.getByRole('button', { name: /^Ações/ }).tap();
        await expect(page.getByRole('button', { name: 'Editar' })).toBeInViewport({ ratio: 1 });
        await expect.poll(() => overflow(page)).toEqual(FITS);
    } finally {
        await cleanup();
    }
});

test('incomes and invoice purchases are cards on small screens', async ({ page, context }) => {
    test.skip(test.info().project.name === 'laptop', 'Laptops have the table.');
    const { cardId, cleanup } = await signedInWithData(context);
    const invoice = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + (today.getUTCDate() >= 28 ? 1 : 0), 1),
    );
    try {
        for (const [path, text, amount] of [
            [`/incomes?month=${month}`, 'Salário da empresa com nome comprido 1', /R\$\s1\.234\.567,89/],
            [`/cards/${cardId}/invoices/${invoice.toISOString().slice(0, 7)}`, `${LONG} 1`, /R\$\s123\.456,79/],
        ] as const) {
            await page.goto(path);
            const card = page.getByRole('row').filter({ hasText: text }).first();
            await card.scrollIntoViewIfNeeded();
            await expect(card.getByText(text)).toBeInViewport({ ratio: 1 });
            await expect(card.getByText(amount)).toBeInViewport({ ratio: 1 });
            expect(await overlaps(card)).toEqual([]);
        }
    } finally {
        await cleanup();
    }
});

test('filters wait behind a button on phones, which names the ones in use', async ({ page, context }) => {
    const phone = test.info().project.name === 'mobile';
    const { cleanup } = await signedInWithData(context);
    const button = page.getByRole('button', { name: 'Filtros', exact: true });
    try {
        for (const [path, field] of [
            ['/expenses', 'Status'],
            ['/incomes', 'Tipo'],
            ['/investments', 'Instituição'],
            ['/cards', 'Cartão'],
            ['/forecast', 'Próximos meses'],
            ['/reports', 'Categoria'],
        ]) {
            await page.goto(path);
            const filter = page.getByRole('main').getByRole('combobox', { name: field, exact: true });
            if (!phone) {
                await expect(filter).toBeVisible();
                await expect(button).toBeHidden();
                continue;
            }
            await expect(button).toHaveAttribute('aria-expanded', 'false');
            await expect(filter).toBeHidden();
            await button.tap();
            await expect(filter).toBeVisible();
            await expect.poll(() => overflow(page)).toEqual(FITS);
        }
        if (!phone) return;

        await page.goto('/budgets');
        await expect(page.getByRole('button', { name: 'Mês de referência' })).toBeHidden();
        await button.tap();
        await expect(page.getByRole('button', { name: 'Mês de referência' })).toBeVisible();

        // Choosing one applies it, and leaves the others at hand for the next choice.
        await page.goto(`/expenses?month=${month}`);
        await button.tap();
        await page.getByRole('combobox', { name: 'Status', exact: true }).tap();
        await page.getByRole('option', { name: 'Pendente' }).tap();
        await expect(page).toHaveURL(/status=PENDING/);
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await expect(button).toBeInViewport();
        await expect(page.getByText(/ de \d{4} · Pendente$/)).toBeVisible();
        await button.tap();
        await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toBeHidden();
        // A new visit starts closed.
        await page.reload();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
    } finally {
        await cleanup();
    }
});

test('the other lists are cards on small screens', async ({ page, context }) => {
    test.skip(test.info().project.name === 'laptop', 'Laptops have the table.');
    const { cleanup } = await signedInWithData(context);
    try {
        for (const [path, list] of [
            ['/investments', 'Carteira de investimentos'],
            ['/cards', 'Meus cartões'],
            ['/cards', 'Faturas'],
            ['/budgets', 'Orçamento por categoria'],
            ['/goals', 'Metas'],
            ['/forecast', 'Saldo mês a mês'],
        ]) {
            await page.goto(path);
            const region = page.getByRole('region', { name: list, exact: true });
            const card = region.locator('tbody tr').first();
            // The list is drawn again while the page finishes loading.
            await expect(() => card.scrollIntoViewIfNeeded({ timeout: 1000 })).toPass();
            await expect
                .poll(() => region.evaluate((element) => element.scrollWidth - element.clientWidth), { message: list })
                .toBeLessThanOrEqual(0);
            expect(await overlaps(card), list).toEqual([]);
        }
    } finally {
        await cleanup();
    }
});

test('the monthly chart starts at the current month', async ({ page, context }) => {
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto('/forecast');
        const chart = page.getByRole('region', { name: 'Entradas e despesas por mês (gráfico)' });
        await chart.scrollIntoViewIfNeeded();
        await expect(chart.locator(`[data-period="${month}"]`)).toBeInViewport({ ratio: 0.95 });
        // Next to its amounts.
        await expect(chart.getByText('R$ 0').filter({ visible: true })).toBeInViewport();
    } finally {
        await cleanup();
    }
});

test('dialogs fit phones and tablets, down to the save button', async ({ page, context }) => {
    test.skip(test.info().project.name === 'laptop', 'Covered by the desktop suite.');
    test.slow();
    const { cleanup } = await signedInWithData(context);
    try {
        for (const [path, name] of [
            ['/expenses', 'Nova despesa'],
            ['/incomes', 'Nova entrada'],
            ['/cards', 'Novo cartão'],
            ['/budgets', 'Definir orçamento'],
            ['/goals', 'Nova meta'],
            ['/investments', 'Novo investimento'],
            ['/forecast', 'Simular cenário'],
        ]) {
            await page.goto(path);
            await page.getByRole('main').getByRole('button', { name, exact: true }).first().tap();
            const dialog = page.locator('dialog[open]');
            await expect(dialog).toBeVisible();
            await expect.poll(() => tooSmall(page, 'dialog[open]'), { message: name }).toEqual([]);
            await expect
                .poll(
                    () =>
                        dialog.evaluate((element) => {
                            const box = element.getBoundingClientRect();
                            return (
                                box.left >= 0 &&
                                box.top >= 0 &&
                                box.right <= window.innerWidth &&
                                box.bottom <= window.innerHeight &&
                                element.scrollWidth <= element.clientWidth
                            );
                        }),
                    { message: name },
                )
                .toBe(true);
            const save = dialog.locator('button[type=submit]').last();
            await save.scrollIntoViewIfNeeded();
            await expect(save).toBeInViewport({ ratio: 1 });
            await dialog.getByRole('button', { name: 'Fechar' }).tap();
            await expect(dialog).toBeHidden();
        }
    } finally {
        await cleanup();
    }
});

test('a one-word tag stays on one line', async ({ page, context }) => {
    const { cleanup } = await signedInWithData(context);
    try {
        await page.goto(`/incomes?month=${month}`);
        const list = page.getByRole('region', { name: 'Histórico de entradas' });
        for (const tag of ['Recorrente', 'Recebido']) {
            const height = async () => (await list.getByText(tag, { exact: true }).first().boundingBox())?.height ?? 99;
            await expect.poll(height, { message: tag }).toBeLessThan(30);
        }
    } finally {
        await cleanup();
    }
});
