'use client';

import { FormDialog, fieldText, type FormValues } from '@/components/form-kit/form-dialog';
import { PercentInput } from '@/components/form-kit/percent-input';
import type { ScenarioSettings } from '@/modules/forecast/scenarios';

/** "10" → 10, "-5" → -5, "" → 0; null when it is not a whole number from −100 to 1000. */
export function parseSimulationPercent(value: string): number | null {
    const text = value.trim();
    if (text === '' || text === '-') return 0;
    if (!/^-?\d+$/.test(text)) return null;
    const number = Number(text);
    return number >= -100 && number <= 1000 ? number : null;
}

/**
 * "Simular cenário": change the coming months' incomes and expenses by a
 * percentage. Only the view changes; nothing is saved.
 */
export function PlanningSimulationDialog({
    initial,
    onClose,
    onSimulate,
}: {
    initial: ScenarioSettings;
    onClose: () => void;
    onSimulate: (settings: ScenarioSettings) => void;
}) {
    async function submit(values: FormValues) {
        const incomeChangePercent = parseSimulationPercent(fieldText(values, 'incomeChange'));
        const expenseChangePercent = parseSimulationPercent(fieldText(values, 'expenseChange'));
        if (incomeChangePercent === null || expenseChangePercent === null) {
            throw new Error('Informe números inteiros entre −100 e 1000.');
        }
        onSimulate({ incomeChangePercent, expenseChangePercent });
    }

    return (
        <FormDialog
            title="Simular cenário"
            intro="Aumente ou reduza, em %, as entradas e as despesas dos próximos meses. Seus lançamentos não mudam."
            submitLabel="Simular"
            onClose={onClose}
            onSubmit={submit}
        >
            <PercentInput
                name="incomeChange"
                label="Entradas (%)"
                defaultValue={initial.incomeChangePercent || ''}
                allowNegative
            />
            <PercentInput
                name="expenseChange"
                label="Despesas (%)"
                defaultValue={initial.expenseChangePercent || ''}
                allowNegative
            />
        </FormDialog>
    );
}
