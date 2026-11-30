import { Card } from '@/components/ecds-v1/compat';
import { formatCurrency } from '@/lib/money';
import { calculateBudgetCarryover } from '@/modules/budgets/carryover';
import type { getCategoryBudgetReport } from '@/modules/budgets/service';
import { BudgetLimitForm } from './forms';

type BudgetCategory = Awaited<ReturnType<typeof getCategoryBudgetReport>>['categories'][number];

const STATUS_LABELS: Record<BudgetCategory['status'], string> = {
    NO_BUDGET: 'Sem orçamento',
    ON_TRACK: 'Dentro do orçamento',
    NEAR_LIMIT: 'Próximo do limite (80% ou mais)',
    AT_LIMIT: 'Limite atingido',
    OVER_LIMIT: 'Orçamento ultrapassado',
};

/** Spending, limit and carryover simulation of one category in a month. */
export function BudgetCategoryCard({
    category,
    previous,
    period,
}: {
    category: BudgetCategory;
    /** Same category in the previous month, used for the carryover simulation. */
    previous?: BudgetCategory;
    period: string;
}) {
    const { limitInCents, remainingInCents } = category;
    const withinLimit = remainingInCents !== null && remainingInCents >= BigInt(0);

    return (
        <Card padding="lg">
            <h2>{category.name}</h2>
            <p><strong>{STATUS_LABELS[category.status]}</strong></p>
            <p>Gasto registrado: {formatCurrency(category.spentInCents)}</p>
            {limitInCents !== null && remainingInCents !== null && (
                <>
                    <p>Limite: {formatCurrency(limitInCents)}</p>
                    <p>
                        {withinLimit ? 'Disponível' : 'Acima do limite'}:
                        {' '}
                        {formatCurrency(withinLimit ? remainingInCents : -remainingInCents)}
                    </p>
                    {!category.rolloverApplied && (
                        <CarryoverSimulation category={{ ...category, limitInCents }} previous={previous} />
                    )}
                    <progress
                        max={100}
                        value={Math.max(0, Math.min(category.percentage ?? 0, 100))}
                        aria-label={`Consumo do orçamento ${category.name}`}
                    />
                    <p>{category.percentage}% utilizado</p>
                </>
            )}
            <BudgetLimitForm
                categoryId={category.categoryId}
                period={period}
                currentLimitInCents={limitInCents?.toString() ?? null}
            />
        </Card>
    );
}

function CarryoverSimulation({
    category,
    previous,
}: {
    category: BudgetCategory & { limitInCents: bigint };
    previous?: BudgetCategory;
}) {
    const carryover = calculateBudgetCarryover({
        previousLimitInCents: previous?.limitInCents ?? null,
        previousSpentInCents: previous?.spentInCents ?? BigInt(0),
        currentLimitInCents: category.limitInCents,
        currentSpentInCents: category.spentInCents,
    });

    return (
        <p>
            Saldo com sobra do mês anterior (simulação):{' '}
            {formatCurrency(carryover.combinedAvailableInCents)}
            {' '}— sobra anterior: {formatCurrency(carryover.previousUnusedInCents)}
        </p>
    );
}
