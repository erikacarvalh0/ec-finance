import type { InvestmentRowData } from './row-view';
import { listInvestments } from '@/modules/finance/service';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { formatCurrency } from '@/lib/money';
import { currentDate } from '@/lib/local-date';
import { formatDate, formatNumber } from '@/lib/format';
import { utcDate } from '@/lib/period';

type Database = Parameters<typeof listInvestments>[0];
export type PortfolioInvestment = Awaited<ReturnType<typeof listInvestments>>[number];
export type InvestmentsSearchParams = {
    period?: string;
    type?: string;
    institution?: string;
    status?: string;
    q?: string;
    page?: string;
    size?: string;
    sort?: string;
};

/** The user's investments as of `now` (future-dated valuations and movements are ignored). */
export async function loadPortfolio(database: Database, userId: string, now: Date): Promise<PortfolioInvestment[]> {
    return (await listInvestments(database, userId)).map((i) => ({
        ...i,
        snapshots: i.snapshots.filter((s) => s.recordedAt <= now),
        cashflows: i.cashflows.filter((c) => c.occurredAt <= now),
    }));
}

export function investmentStatus(i: PortfolioInvestment, now: Date) {
    return i.archivedAt
        ? 'Arquivado'
        : !i.maturityAt
          ? 'Ativo'
          : i.maturityAt < utcDate(currentDate(now))
            ? 'Vencido'
            : i.maturityAt.getTime() - now.getTime() <= 30 * 86400000
              ? 'Vencendo'
              : 'Ativo';
}

/** The table filters (search, type, institution, status): shared by the page and the create action. */
export function matchesInvestmentFilters(i: PortfolioInvestment, filters: InvestmentsSearchParams, now: Date) {
    return (
        (!filters.q ||
            `${i.name} ${i.product ?? ''}`.toLocaleLowerCase('pt-BR').includes(filters.q.toLocaleLowerCase('pt-BR'))) &&
        (!filters.type || i.type === filters.type) &&
        (!filters.institution || i.institution === filters.institution) &&
        (!filters.status || investmentStatus(i, now) === filters.status)
    );
}

/** Portfolio table row as plain data; `totalInCents` is the portfolio total used for the share column. */
export function investmentRowData(
    i: PortfolioInvestment,
    { totalInCents, now }: { totalInCents: bigint; now: Date },
): InvestmentRowData {
    const p = summarizeInvestmentPerformance(i.snapshots, i.cashflows);
    const lastValuation = i.snapshots.reduce<Date | null>(
        (latest, s) => (!latest || s.recordedAt > latest ? s.recordedAt : latest),
        null,
    );
    return {
        id: i.id,
        name: i.name,
        product: i.product,
        type: i.type,
        institution: i.institution,
        contractedRate: i.contractedRate,
        balance: p.currentBalanceInCents === null ? '—' : formatCurrency(p.currentBalanceInCents),
        valuedAt: lastValuation ? formatDate(lastValuation) : '—',
        share:
            p.currentBalanceInCents !== null && totalInCents > BigInt(0)
                ? formatNumber((Number(p.currentBalanceInCents) * 100) / Number(totalInCents), 2) + '%'
                : '—',
        status: investmentStatus(i, now),
        archived: Boolean(i.archivedAt),
    };
}
