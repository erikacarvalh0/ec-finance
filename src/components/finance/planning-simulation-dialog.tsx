'use client';

import { FormDialog, fieldText, type FormValues } from '@/components/form-kit/form-dialog';
import { parsePercentInput, PercentInput } from '@/components/form-kit/percent-input';
import type { ScenarioSettings } from '@/modules/forecast/scenarios';

const validateChange = (value: number) =>
    Number.isInteger(value) && value >= -100 && value <= 1000
        ? undefined
        : 'Informe um número inteiro entre −100 e 1000.';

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
        const incomeChangePercent = parsePercentInput(fieldText(values, 'incomeChange')) ?? 0;
        const expenseChangePercent = parsePercentInput(fieldText(values, 'expenseChange')) ?? 0;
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
                validate={validateChange}
            />
            <PercentInput
                name="expenseChange"
                label="Despesas (%)"
                defaultValue={initial.expenseChangePercent || ''}
                allowNegative
                validate={validateChange}
            />
        </FormDialog>
    );
}
