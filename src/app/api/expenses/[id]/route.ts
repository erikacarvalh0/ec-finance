import { deleteArchivedExpense } from '@/modules/expenses/delete';
import { prisma } from '@/lib/prisma';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { updateOwnedExpense } from '@/modules/finance/edit-record';

export const runtime = 'nodejs';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const result = await updateOwnedExpense(prisma, userId, id, await request.json());

        return Response.json(
            {
                expense: {
                    ...result,
                    amountInCents: result.amountInCents.toString(),
                },
            },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        return toErrorResponse(error, { invalidMessage: 'Invalid expense update' });
    }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const userId = await requireCurrentUserId();
        const { id } = await params;
        const result = await deleteArchivedExpense(prisma, userId, id);
        if (result === 'not-found') return Response.json({ error: 'Despesa não encontrada.' }, { status: 404 });
        if (result === 'protected')
            return Response.json(
                { error: 'Somente despesas arquivadas sem histórico ou vínculo financeiro podem ser excluídas.' },
                { status: 409 },
            );
        return new Response(null, { status: 204 });
    } catch (error) {
        return toErrorResponse(error);
    }
}
