// Takes the README's screenshots with an invented account, in docs/images.
// Needs a production build served with the e2e settings of playwright.config.ts and the local test
// database: node scripts/readme-screenshots.mjs [http://127.0.0.1:3100]
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { chromium } from '@playwright/test';

const baseURL = process.argv[2] ?? 'http://127.0.0.1:3100';
const datasourceUrl = 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public';
const out = new URL('../docs/images/', import.meta.url).pathname;
const db = new PrismaClient({ datasourceUrl });
const userId = randomUUID();
const now = new Date();

const reais = (value) => BigInt(Math.round(value * 100));
/** A day `ago` months before this one. */
const day = (ago, date) => new Date(Date.UTC(now.getFullYear(), now.getMonth() - ago, date));
const period = (ago) => day(ago, 1).toISOString().slice(0, 7);
const MONTHS = 6;
const past = Array.from({ length: MONTHS }, (_, index) => MONTHS - 1 - index);

async function seed() {
    const sessionToken = randomUUID();
    await db.user.create({
        data: { id: userId, name: 'Marina Lopes', onboardedAt: now, categoriesInitializedAt: now },
    });
    await db.session.create({ data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) } });

    const categories = {};
    for (const [sortOrder, [name, color, iconBackground, icon, type = 'EXPENSE']] of [
        ['Alimentação', '#16C6A2', '#D5F6EF', 'shopping-cart'],
        ['Moradia', '#12BCE5', '#D5F3FA', 'house'],
        ['Transporte', '#9B68E8', '#EDE4FB', 'car-front'],
        ['Saúde', '#F45AA7', '#FDE1EF', 'heart'],
        ['Lazer', '#F5A623', '#FDEFD7', 'ellipsis'],
        ['Salário', '#43A047', '#DDEEDE', 'briefcase', 'INCOME'],
        ['Freelance', '#3E7BFA', '#DCE7FE', 'wallet', 'INCOME'],
    ].entries())
        categories[name] = (
            await db.category.create({ data: { userId, name, color, iconBackground, icon, type, sortOrder } })
        ).id;

    const connection = await db.bankConnection.create({
        data: { userId, provider: 'manual', externalItemId: userId },
    });
    const card = await db.creditCard.create({
        data: {
            userId,
            connectionId: connection.id,
            externalAccountId: `manual:${userId}`,
            name: 'Cartão Azul',
            closingDay: 28,
            dueDay: 5,
            creditLimitInCents: reais(8000),
        },
    });

    const invoices = new Map(past.map((ago) => [ago, 0]));
    const expense = (description, value, category, date, more = {}) =>
        db.expense.create({
            data: {
                userId,
                description,
                amountInCents: reais(value),
                categoryId: categories[category],
                date,
                type: 'VARIABLE',
                paymentMethod: 'PIX',
                ...more,
            },
        });
    const settle = (expenseId, ago) =>
        db.expenseOccurrence.create({
            data: { userId, expenseId, dueMonth: day(ago, 1), status: 'SETTLED', settledAt: day(ago, 10) },
        });

    // Every month: charged from the first one on, all paid but this month's last.
    for (const [description, value, category, date, paid = true] of [
        ['Aluguel', 1950, 'Moradia', 5],
        ['Condomínio', 420, 'Moradia', 8],
        ['Internet', 109.9, 'Moradia', 10],
        ['Academia', 99.9, 'Saúde', 12],
        ['Conta de luz', 168.4, 'Moradia', 28, false],
    ]) {
        const { id } = await expense(description, value, category, day(MONTHS - 1, date), { type: 'FIXED' });
        for (const ago of past) if (ago || paid) await settle(id, ago);
    }
    // On the card: a subscription, a plan in installments and each month's purchases.
    const onCard = { paymentMethod: 'CREDIT', cardId: card.id };
    await expense('Streaming de filmes', 44.9, 'Lazer', day(MONTHS - 1, 7), { ...onCard, type: 'FIXED' });
    await expense('Notebook', 3600, 'Lazer', day(3, 14), { ...onCard, installments: 12 });
    for (const ago of past) invoices.set(ago, 44.9 + (ago <= 3 ? 300 : 0));
    const factors = [1.08, 0.94, 1.17, 0.89, 1.02, 1];
    for (const ago of past) {
        const factor = factors[MONTHS - 1 - ago];
        for (const [description, value, category, date] of [
            ['Supermercado', 486.3, 'Alimentação', 3],
            ['Farmácia', 87.6, 'Saúde', 6],
            ['Posto de gasolina', 210, 'Transporte', 9],
            ['Restaurante', 134.8, 'Alimentação', 13],
            ['Cinema', 68, 'Lazer', 16],
            ['Supermercado', 392.7, 'Alimentação', 18],
            ['Corridas por aplicativo', 74.5, 'Transporte', 21],
        ]) {
            const amount = Math.round(value * factor * 100) / 100;
            invoices.set(ago, invoices.get(ago) + amount);
            await expense(description, amount, category, day(ago, date), onCard);
        }
        const { id } = await expense('Feira', 118 * factor, 'Alimentação', day(ago, 11));
        await settle(id, ago);
        if (ago)
            await db.invoicePayment.create({
                data: {
                    userId,
                    cardId: card.id,
                    period: period(ago),
                    idempotencyKey: randomUUID(),
                    amountInCents: reais(invoices.get(ago)),
                    paidAt: day(ago - 1, 5),
                },
            });
    }

    const income = async (description, value, category, type, date, months) => {
        const { id } = await db.income.create({
            data: { userId, description, amountInCents: reais(value), categoryId: categories[category], type, date },
        });
        for (const ago of months)
            await db.incomeOccurrence.create({
                data: { userId, incomeId: id, dueMonth: day(ago, 1), status: 'SETTLED', settledAt: day(ago, 5) },
            });
    };
    await income('Salário', 6800, 'Salário', 'RECURRING', day(MONTHS - 1, 5), past);
    for (const [ago, value] of [
        [4, 900],
        [2, 1350],
        [0, 1100],
    ])
        await income('Projeto de design', value, 'Freelance', 'OTHER', day(ago, 15), [ago]);

    for (const [name, limit] of [
        ['Alimentação', 1300],
        ['Moradia', 2800],
        ['Transporte', 350],
        ['Saúde', 250],
        ['Lazer', 400],
    ])
        await db.categoryBudget.create({
            data: { userId, categoryId: categories[name], period: period(0), limitInCents: reais(limit) },
        });

    const investments = {};
    for (const [name, type, institution, start, deposit, rate] of [
        ['Tesouro Selic 2029', 'Tesouro Direto', 'Corretora Horizonte', 9000, 500, 1.009],
        ['CDB liquidez diária', 'Renda Fixa', 'Banco Aurora', 6000, 300, 1.0085],
        ['Fundo de ações Brasil', 'Renda Variável', 'Corretora Horizonte', 3500, 200, 1.012],
    ]) {
        const { id } = await db.investment.create({ data: { userId, name, type, institution, appliedAt: day(11, 1) } });
        investments[name] = id;
        let balance = start;
        for (let ago = 11; ago >= 0; ago--) {
            const amount = ago === 11 ? start : deposit;
            if (ago < 11) balance = balance * rate + deposit;
            await db.investmentCashflow.create({
                data: {
                    userId,
                    investmentId: id,
                    type: 'DEPOSIT',
                    amountInCents: reais(amount),
                    occurredAt: day(ago, 1),
                },
            });
            await db.investmentSnapshot.create({
                data: { userId, investmentId: id, amountInCents: reais(balance), recordedAt: day(ago, 2) },
            });
        }
    }
    for (const [name, target, years, investment] of [
        ['Reserva de emergência', 20000, 1, 'Tesouro Selic 2029'],
        ['Viagem para o Chile', 12000, 1, 'CDB liquidez diária'],
        ['Entrada do apartamento', 60000, 4, 'Fundo de ações Brasil'],
    ])
        await db.financialGoal.create({
            data: {
                userId,
                name,
                targetInCents: reais(target),
                deadline: new Date(Date.UTC(now.getFullYear() + years, 11, 1)),
                investments: {
                    create: {
                        user: { connect: { id: userId } },
                        investment: { connect: { id: investments[investment] } },
                    },
                },
            },
        });
    return { sessionToken, cardId: card.id };
}

async function shoot({ sessionToken, cardId }) {
    mkdirSync(out, { recursive: true });
    const browser = await chromium.launch();
    try {
        const open = async (options) => {
            const context = await browser.newContext({ baseURL, locale: 'pt-BR', deviceScaleFactor: 2, ...options });
            await context.addCookies([{ name: 'authjs.session-token', value: sessionToken, url: baseURL }]);
            return context.newPage();
        };
        const desktop = await open({ viewport: { width: 1360, height: 900 } });
        const phone = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        for (const [page, name, path, below] of [
            [desktop, 'overview', '/'],
            [desktop, 'invoice', `/cards/${cardId}/invoices/${period(0)}`],
            [desktop, 'budgets', '/budgets'],
            [desktop, 'forecast', '/forecast'],
            [desktop, 'investments', '/investments'],
            [phone, 'phone-overview', '/'],
            [phone, 'phone-expenses', '/expenses', 'Compras no cartão contam'],
        ]) {
            const response = await page.goto(path, { waitUntil: 'networkidle' });
            if (!response.ok()) throw new Error(`${path}: ${response.status()}`);
            await page.evaluate(() => document.fonts.ready);
            // On a phone, the list itself: starts at the line under this text, below the fixed menu button.
            if (below)
                await page
                    .getByRole('note')
                    .filter({ hasText: below })
                    .evaluate((note) =>
                        window.scrollTo({
                            top: note.getBoundingClientRect().bottom + scrollY - 80,
                            behavior: 'instant',
                        }),
                    );
            await page.screenshot({ path: `${out}${name}.png`, animations: 'disabled' });
        }
    } finally {
        await browser.close();
    }
}

try {
    await shoot(await seed());
} finally {
    await db.user.deleteMany({ where: { id: userId } });
    await db.$disconnect();
}
