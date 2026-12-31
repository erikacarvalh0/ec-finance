import { z } from 'zod';

const positiveMoney = z
    .string()
    .regex(/^[1-9][0-9]*$/, 'Amount must be a positive integer in cents')
    .max(18);

const nonNegativeMoney = z
    .string()
    .regex(/^(0|[1-9][0-9]*)$/, 'Amount must be a non-negative integer in cents')
    .max(18);

const dateSchema = z.iso.date();

export const expenseInputSchema = z
    .object({
        description: z.string().trim().min(1).max(255),
        amountInCents: positiveMoney,
        paymentMethod: z.enum(['PIX', 'CREDIT', 'DEBIT', 'AUTOMATIC_DEBIT', 'OTHER']),
        type: z.enum(['FIXED', 'VARIABLE']),
        date: dateSchema.optional(),
        installments: z.number().int().min(1).max(120).default(1),
        cardId: z.string().trim().min(1).optional(),
        categoryId: z.string().trim().min(1).optional(),
    })
    .refine((data) => !data.cardId || data.paymentMethod === 'CREDIT', {
        path: ['cardId'],
        message: 'Only credit purchases can be assigned to a card',
    });

/** A monthly fixed expense may end on a date (inclusive); used when creating and editing. */
export const expenseWithEndSchema = expenseInputSchema
    .safeExtend({
        endsOn: dateSchema.nullable().optional(),
    })
    .superRefine((value, ctx) => {
        if (value.endsOn && (value.type !== 'FIXED' || value.installments > 1)) {
            ctx.addIssue({
                code: 'custom',
                path: ['endsOn'],
                message: 'Only monthly fixed expenses can have an end date',
            });
        }

        // It ends with its month: the 20th still includes that month's charge on the 30th.
        if (value.endsOn && value.date && value.endsOn.slice(0, 7) < value.date.slice(0, 7)) {
            ctx.addIssue({
                code: 'custom',
                path: ['endsOn'],
                message: 'End date must not precede the start date',
            });
        }
    });

export const incomeInputSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('OTHER'),
        description: z.string().trim().min(1).max(255).optional(),
        date: dateSchema.optional(),
        amountInCents: positiveMoney,
        categoryId: z.string().trim().min(1).optional(),
    }),
    z
        .object({
            type: z.literal('RECURRING'),
            amountInCents: positiveMoney,
            categoryId: z.string().trim().min(1).optional(),
            responsible: z.string().trim().min(1).max(150).optional(),
            description: z.string().trim().min(1).max(255),
            date: dateSchema,
            /** Last day it counts (the form's "Encerrar recorrência em"); open-ended when absent. */
            endsOn: dateSchema.optional(),
        })
        .refine((value) => !value.endsOn || value.endsOn >= value.date, {
            path: ['endsOn'],
            message: 'End date must not precede the start date',
        }),
]);

export const investmentInputSchema = z
    .object({
        name: z.string().trim().min(1).max(120),
        type: z.enum(['Renda Fixa', 'Tesouro Direto', 'Renda Variável', 'Outros']).optional(),
        institution: z.string().trim().max(120).optional(),
        product: z.string().trim().max(120).optional(),
        appliedAt: dateSchema.optional(),
        maturityAt: dateSchema.optional(),
        contractedRate: z.string().trim().max(120).optional(),
        amountInCents: positiveMoney.optional(),
    })
    .refine((d) => !d.amountInCents || !!(d.type && d.appliedAt), {
        path: ['appliedAt'],
        message: 'Tipo e aplicação obrigatórios',
    })
    .refine((d) => !d.maturityAt || (!!d.appliedAt && d.maturityAt >= d.appliedAt), {
        path: ['maturityAt'],
        message: 'Vencimento anterior à aplicação',
    });

export const investmentSnapshotInputSchema = z.object({
    amountInCents: nonNegativeMoney,
    recordedAt: dateSchema,
});
