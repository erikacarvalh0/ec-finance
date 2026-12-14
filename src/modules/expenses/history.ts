import { z } from 'zod';

const filters = z.object({
    type: z.enum(['FIXED', 'VARIABLE']).optional(),
    paymentMethod: z.enum(['PIX', 'CREDIT', 'DEBIT', 'AUTOMATIC_DEBIT', 'OTHER']).optional(),
    search: z.string().trim().max(100).optional(),
    month: z
        .string()
        .regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/)
        .optional(),
    categoryId: z.string().trim().min(1).max(200).optional(),
    status: z.enum(['PENDING', 'SETTLED', 'CANCELED']).optional(),
    archived: z.boolean().optional(),
    cursor: z
        .string()
        .trim()
        .max(200)
        .transform((value) => value || undefined)
        .optional(),
});

export type ExpenseHistoryFilters = z.input<typeof filters>;

export function parseExpenseHistoryFilters(input: ExpenseHistoryFilters) {
    const parsed = filters.parse(input);

    return {
        type: parsed.type,
        paymentMethod: parsed.paymentMethod,
        search: parsed.search || undefined,
        ...(parsed.month ? { month: parsed.month } : {}),
        ...(parsed.categoryId ? { categoryId: parsed.categoryId } : {}),
        ...(parsed.status ? { status: parsed.status } : {}),
        archived: parsed.archived,
        cursor: parsed.cursor,
    };
}
