import { z } from 'zod';
export const scenarioSchema = z.enum(['CONSERVATIVE', 'BASE', 'OPTIMISTIC']);
const rate = z.number().finite().gt(-100).max(10000);
export const assumptionsSchema = z
    .object({
        initialBalanceInCents: z.string().regex(/^\d{1,15}$/),
        referenceDate: z.iso.date(),
        expectedRate: rate,
        periodicity: z.enum(['MONTHLY', 'ANNUAL']),
        rateKind: z.enum(['FIXED', 'INDEXED', 'VARIABLE']),
        indexer: z.string().trim().min(1).max(80).optional(),
        indexerAnnualRate: rate.optional(),
        maturityDate: z.iso.date().nullable(),
        reinvestmentAnnualRate: rate.nullable(),
        costsAndTaxes: z.enum(['GROSS', 'EXPLICIT']),
        annualCostRate: z.number().finite().min(0).lt(100).optional(),
        gainTaxRate: z.number().finite().min(0).max(100).optional(),
        flows: z
            .array(
                z.object({
                    date: z.iso.date(),
                    type: z.enum(['DEPOSIT', 'WITHDRAWAL']),
                    amountInCents: z.string().regex(/^[1-9]\d{0,14}$/),
                }),
            )
            .max(500),
    })
    .superRefine((v, ctx) => {
        if (v.rateKind === 'INDEXED' && (!v.indexer || v.indexerAnnualRate === undefined))
            ctx.addIssue({ code: 'custom', path: ['indexer'], message: 'Informe a hipótese do indexador.' });
        if (v.maturityDate && v.maturityDate < v.referenceDate)
            ctx.addIssue({ code: 'custom', path: ['maturityDate'], message: 'Vencimento anterior à referência.' });
        if (v.costsAndTaxes === 'EXPLICIT' && (v.annualCostRate === undefined || v.gainTaxRate === undefined))
            ctx.addIssue({ code: 'custom', path: ['costsAndTaxes'], message: 'Informe custos e tributos.' });
        if (v.flows.some((f) => f.date <= v.referenceDate))
            ctx.addIssue({
                code: 'custom',
                path: ['flows'],
                message: 'Movimentações devem ser posteriores à referência.',
            });
    });
export type ProjectionAssumptions = z.infer<typeof assumptionsSchema>;

// Server-side gate for stored or submitted assumptions: the projection engine
// and the client components only receive data that already passed the schema,
// so zod never has to ship to the browser.
export function parseProjectionAssumptions(input: unknown): ProjectionAssumptions | null {
    const parsed = assumptionsSchema.safeParse(input);
    return parsed.success ? parsed.data : null;
}
