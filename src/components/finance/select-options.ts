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
    { value: 'RECURRING', label: 'Recorrente' },
    { value: 'OTHER', label: 'Eventual' },
];

export const PAGE_SIZE_OPTIONS: readonly SelectOption[] = [10, 25, 50].map((size) => ({
    value: String(size),
    label: String(size),
}));

export const NO_CATEGORY_OPTION: SelectOption = { value: '', label: 'Sem categoria' };

/** The label of a chosen option, for a FilterBar's summary; nothing for "all". */
export const chosenLabel = (options: ReadonlyArray<SelectOption>, value?: string) =>
    value ? options.find((option) => option.value === value)?.label : undefined;

export function categoryOptions(categories: ReadonlyArray<{ id: string; name: string }>): SelectOption[] {
    return categories.map((category) => ({ value: category.id, label: category.name }));
}
