import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { createExpense, listExpenses } from '@/modules/finance/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await requireCurrentUserId();
        const expenses = await listExpenses(prisma, userId);

        return Response.json(
            {
                expenses: expenses.map((expense) => ({
                    ...expense,
                    amountInCents: expense.amountInCents.toString(),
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
        const expense = await createExpense(prisma, userId, await request.json());

        return Response.json(
            {
                expense: {
                    ...expense,
                    amountInCents: expense.amountInCents.toString(),
                },
            },
            { status: 201 },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid expense' });
    }
}
