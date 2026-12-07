'use server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { runAction } from '@/lib/run-action';
import { addInvestmentSnapshot } from '@/modules/finance/service';
import { recordInvestmentCashflow } from '@/modules/investments/cashflows';
const metadata = z.object({
    name: z.string().trim().min(1).max(120),
    type: z.string().trim().max(120),
    institution: z.string().trim().max(120),
    product: z.string().trim().max(120),
    contractedRate: z.string().trim().max(120),
});
export async function manageInvestment(id: string, form: FormData) {
    const session = await auth();
    if (!session?.user?.id) throw new Error('Não autorizado');
    const action = form.get('action');
    const where = { id, userId: session.user.id };
    if (action === 'archive' || action === 'restore') {
        const result = await prisma.investment.updateMany({
            where,
            data: { archivedAt: action === 'archive' ? new Date() : null },
        });
        if (!result.count) throw new Error('Investimento não encontrado');
    } else if (action === 'edit') {
        const data = metadata.parse(Object.fromEntries(form));
        const result = await prisma.investment.updateMany({
            where,
            data: {
                name: data.name,
                type: data.type || null,
                institution: data.institution || null,
                product: data.product || null,
                contractedRate: data.contractedRate || null,
            },
        });
        if (!result.count) throw new Error('Investimento não encontrado');
    } else throw new Error('Ação inválida');
    revalidatePath('/investments');
    revalidatePath('/investments/' + id);
    redirect('/investments/' + id);
}

/*
 * Adding a valuation or a movement returns the new record as plain data; the
 * form renders it with the page's own item builders (./rows) right away (see
 * live-list). The revalidation still refreshes the summaries and charts.
 */
export type NewSnapshot = { id: string; amountInCents: bigint; recordedAt: Date };
export type NewCashflow = { id: string; type: 'DEPOSIT' | 'WITHDRAWAL'; amountInCents: bigint; occurredAt: Date };
function revalidateInvestment(investmentId: string) {
    revalidatePath('/investments');
    revalidatePath('/investments/' + investmentId);
}

// Arguments come from the client: the services re-validate them with zod.
export async function addInvestmentSnapshotAction(
    investmentId: string,
    input: unknown,
): Promise<ActionResult<NewSnapshot[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const snapshot = await addInvestmentSnapshot(
                prisma,
                userId,
                String(investmentId),
                input as Parameters<typeof addInvestmentSnapshot>[3],
            );
            revalidateInvestment(investmentId);
            return [{ id: snapshot.id, amountInCents: snapshot.amountInCents, recordedAt: snapshot.recordedAt }];
        },
        { invalidMessage: 'Invalid valuation' },
    );
}

export async function addInvestmentCashflowAction(
    investmentId: string,
    input: unknown,
): Promise<ActionResult<NewCashflow[]>> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const cashflow = await recordInvestmentCashflow(
                prisma,
                userId,
                String(investmentId),
                input as Parameters<typeof recordInvestmentCashflow>[3],
            );
            revalidateInvestment(investmentId);
            return [
                {
                    id: cashflow.id,
                    type: cashflow.type,
                    amountInCents: cashflow.amountInCents,
                    occurredAt: cashflow.occurredAt,
                },
            ];
        },
        { invalidMessage: 'Invalid investment cashflow' },
    );
}
