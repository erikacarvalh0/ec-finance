'use server';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { NotFoundError } from '@/lib/errors';
import { runAction } from '@/lib/run-action';
import { addInvestmentSnapshot } from '@/modules/finance/service';
import { recordInvestmentCashflow } from '@/modules/investments/cashflows';

const optionalText = z
    .string()
    .trim()
    .max(120)
    .transform((value) => value || null);
const metadata = z.object({
    name: z.string().trim().min(1).max(120),
    type: z
        .union([z.enum(['Renda Fixa', 'Tesouro Direto', 'Renda Variável', 'Outros']), z.literal('')])
        .transform((value) => value || null),
    institution: optionalText,
    product: optionalText,
    contractedRate: optionalText,
});
export type InvestmentMetadata = z.input<typeof metadata>;

/** Edits the name, type, institution, product and rate. Arguments come from the client. */
export async function updateInvestmentAction(id: string, input: unknown): Promise<ActionResult> {
    return runAction(
        async () => {
            const userId = await requireCurrentUserId();
            const data = metadata.parse(input);
            const result = await prisma.investment.updateMany({ where: { id: String(id), userId }, data });
            if (!result.count) throw new NotFoundError('Investment not found');
            revalidateInvestment(String(id));
        },
        { invalidMessage: 'Invalid investment' },
    );
}

/** Archives (keeps the balance and history) or restores an investment. */
export async function setInvestmentArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
    return runAction(async () => {
        const userId = await requireCurrentUserId();
        const result = await prisma.investment.updateMany({
            where: { id: String(id), userId },
            data: { archivedAt: archived === true ? new Date() : null },
        });
        if (!result.count) throw new NotFoundError('Investment not found');
        revalidateInvestment(String(id));
    });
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
