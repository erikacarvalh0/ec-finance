import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { MonthSelector } from '@/components/dashboard/month-selector';
import styles from './index.module.css';
import { categoryOptions, EXPENSE_TYPE_OPTIONS, PAYMENT_METHOD_OPTIONS } from '@/components/finance/select-options';

export function ExpenseFilters({
    archived,
    search,
    type,
    paymentMethod,
    month,
    categoryId,
    categories = [],
    status,
}: {
    archived: boolean;
    search: string;
    type?: string;
    paymentMethod?: string;
    month?: string;
    categoryId?: string;
    categories?: Array<{ id: string; name: string }>;
    status?: string;
}) {
    return (
        <form action="/expenses" className={styles['expense-filters']}>
            {archived && <input type="hidden" name="view" value="archived" />}
            <Select
                name="status"
                label="Status"
                defaultValue={status ?? ''}
                options={[
                    { value: '', label: 'Todos' },
                    { value: 'PENDING', label: 'Pendente' },
                    { value: 'SETTLED', label: 'Paga' },
                    { value: 'CANCELED', label: 'Cancelada' },
                ]}
            />
            <MonthSelector month={month ?? ''} filter />
            <Select
                name="type"
                label="Tipo"
                defaultValue={type ?? ''}
                options={[{ value: '', label: 'Todos' }, ...EXPENSE_TYPE_OPTIONS]}
            />
            <Select
                name="categoryId"
                label="Categoria"
                defaultValue={categoryId ?? ''}
                options={[{ value: '', label: 'Todas' }, ...categoryOptions(categories)]}
            />
            <Select
                name="paymentMethod"
                label="Forma de pagamento"
                defaultValue={paymentMethod ?? ''}
                options={[{ value: '', label: 'Todas' }, ...PAYMENT_METHOD_OPTIONS]}
            />
            <label className={styles['expense-filters__search']}>
                Pesquisar descrição
                <Input name="search" type="search" maxLength={100} defaultValue={search} />
            </label>
            <Button type="submit">Aplicar filtros</Button>
        </form>
    );
}
