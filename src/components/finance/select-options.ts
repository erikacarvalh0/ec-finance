import type { SelectOption } from '@/components/ecds-v1/select';

export const PAYMENT_METHOD_OPTIONS: readonly SelectOption[] = [
    { value: 'PIX', label: 'Pix' },
    { value: 'CREDIT', label: 'Crédito' },
    { value: 'DEBIT', label: 'Débito' },
    { value: 'AUTOMATIC_DEBIT', label: 'Débito automático' },
    { value: 'OTHER', label: 'Outros' },
];

export const EXPENSE_TYPE_OPTIONS: readonly SelectOption[] = [
    { value: 'VARIABLE', label: 'Variável' },
    { value: 'FIXED', label: 'Fixa' },
];

export const INCOME_TYPE_OPTIONS: readonly SelectOption[] = [
    { value: 'SALARY', label: 'Salário' },
    { value: 'RECURRING', label: 'Recorrente' },
    { value: 'OTHER', label: 'Outros' },
];

export const NO_CATEGORY_OPTION: SelectOption = { value: '', label: 'Sem categoria' };

export function categoryOptions(categories: ReadonlyArray<{ id: string; name: string }>): SelectOption[] {
    return categories.map((category) => ({ value: category.id, label: category.name }));
}
