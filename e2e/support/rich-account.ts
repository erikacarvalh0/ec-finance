import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import type { BrowserContext } from '@playwright/test';

// The account the responsive and accessibility specs open every page with.

export const month = new Date().toISOString().slice(0, 7);
/** The card closes on this day: a purchase from it on goes to the next month's invoice. */
const CLOSING_DAY = 28;
/** Today, but never past the day before the card closes, so the purchases stay in this month's invoice. */
const today = new Date(
    `${month}-${String(Math.min(new Date().getUTCDate(), CLOSING_DAY - 1)).padStart(2, '0')}T00:00:00Z`,
);
export const LONG = 'Supermercado e padaria do bairro com um nome bem comprido';

/** A signed-in user with something on every page, long names and large amounts included. */
export async function signedInWithData(context: BrowserContext) {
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
                closingDay: CLOSING_DAY,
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
