import type { PrismaClient } from '@prisma/client';
import { ConflictError } from '@/lib/errors';

/**
 * The most records of each kind one account may hold: years of normal use, and
 * a stop for anyone filling the database, which is shared by all accounts.
 */
export const ACCOUNT_LIMITS = {
    expense: { max: 20_000, label: 'despesas' },
    income: { max: 5_000, label: 'entradas' },
    category: { max: 200, label: 'categorias' },
    categoryBudget: { max: 5_000, label: 'orçamentos' },
    creditCard: { max: 50, label: 'cartões' },
    invoicePayment: { max: 2_000, label: 'pagamentos de fatura' },
    investment: { max: 500, label: 'investimentos' },
    investmentSnapshot: { max: 5_000, label: 'atualizações de saldo' },
    investmentCashflow: { max: 5_000, label: 'movimentações de investimento' },
    financialGoal: { max: 200, label: 'metas' },
    financialGoalMovement: { max: 5_000, label: 'movimentações de metas' },
    expenseOccurrence: { max: 20_000, label: 'registros de pagamento' },
    incomeOccurrence: { max: 5_000, label: 'registros de recebimento' },
} as const;

type Kind = keyof typeof ACCOUNT_LIMITS;

/**
 * Throws when `adding` more records would pass the account's limit. Archived
 * records count: they take the same space. Simultaneous requests may pass the
 * limit by a few, which is fine for its purpose.
 */
export async function requireRoom<K extends Kind>(
    database: Pick<PrismaClient, K>,
    userId: string,
    kind: K,
    adding = 1,
) {
    const { max, label } = ACCOUNT_LIMITS[kind];
    const records = database[kind] as unknown as { count(args: { where: { userId: string } }): Promise<number> };
    if ((await records.count({ where: { userId } })) + adding > max) {
        throw new ConflictError(
            `Sua conta chegou ao limite de ${max.toLocaleString('pt-BR')} ${label}. Exclua registros que não usa mais para adicionar outros.`,
        );
    }
}
