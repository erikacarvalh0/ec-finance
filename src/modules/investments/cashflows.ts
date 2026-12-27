import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { NotFoundError } from '@/lib/errors';
import { requireRoom } from '@/lib/account-limits';
import { parseCents } from '@/lib/money';
import { utcDate } from '@/lib/period';

type Database = Pick<PrismaClient, 'investment' | 'investmentCashflow'>;

const cashflowSchema = z.object({
    type: z.enum(['DEPOSIT', 'WITHDRAWAL']),
    amountInCents: z
        .string()
        .regex(/^[1-9][0-9]*$/)
        .max(18),
    occurredAt: z.iso.date(),
});

export async function recordInvestmentCashflow(
    database: Database,
    userId: string,
    investmentId: string,
    input: z.input<typeof cashflowSchema>,
) {
    if (!userId.trim() || !investmentId.trim()) {
        throw new Error('Authenticated owner and investment ID are required');
    }

    const parsed = cashflowSchema.parse(input);
    const amountInCents = parseCents(parsed.amountInCents);

    const investment = await database.investment.findFirst({
        where: { id: investmentId, userId },
        select: { id: true },
    });

    if (!investment) {
        throw new NotFoundError('Investment not found');
    }

    await requireRoom(database, userId, 'investmentCashflow');
    return database.investmentCashflow.create({
        data: {
            investmentId,
            userId,
            type: parsed.type,
            amountInCents,
            occurredAt: utcDate(parsed.occurredAt),
        },
    });
}
