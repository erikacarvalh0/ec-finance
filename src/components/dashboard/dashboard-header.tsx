import { MonthSelector } from './month-selector';
import { PageHeader } from '@/components/page-header';

type DashboardHeaderProps = {
    name?: string | null;
    month: string;
};

export function DashboardHeader({ name, month }: DashboardHeaderProps) {
    return (
        <PageHeader
            title="Visão geral"
            description={name ? `Olá, ${name}.` : 'Olá! :)'}
            actions={<MonthSelector month={month} />}
        >
            <p>Acompanhe suas finanças.</p>
        </PageHeader>
    );
}
