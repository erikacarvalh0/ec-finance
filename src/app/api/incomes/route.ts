import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { createIncome, listIncomes } from '@/modules/finance/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await requireCurrentUserId();
        const incomes = await listIncomes(prisma, userId);

        return Response.json(
            {
                incomes: incomes.map((income) => ({
                    ...income,
                    amountInCents: income.amountInCents.toString(),
                })),
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}

export async function POST(request: Request) {
    try {
        const userId = await requireCurrentUserId();
        const income = await createIncome(prisma, userId, await request.json());

        return Response.json(
            {
                income: {
                    ...income,
                    amountInCents: income.amountInCents.toString(),
                },
            },
            { status: 201 },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid income' });
    }
}
