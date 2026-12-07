// Runs in the browser (the projection recalculates as the user changes scenario
// or horizon), so it takes assumptions already validated on the server by
// parseProjectionAssumptions and must not import zod at runtime.
import type { ProjectionAssumptions } from './projection-assumptions';

type Assumptions = ProjectionAssumptions | null | undefined;

const day = 86400000;
const timestamp = (date: string) => Date.parse(date + 'T00:00:00Z');
const iso = (date: number) => new Date(date).toISOString().slice(0, 10);
export const annualToMonthly = (rate: number) => Math.expm1(Math.log1p(rate / 100) / 12);
type Point = { date: string; projected: number; baseline: number; deposits: number; withdrawals: number; gain: number };
type Result = { points: Point[]; gross: boolean };
type Failure = { reason: string };
const failure = (reason: string): Failure => ({ reason });
const safe = (value: number) => Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;

// Indexed rates are explicitly expressed as a percentage of the assumed annual index.
// For fixed/variable rates, expectedRate is an effective percentage per selected period.
function annualRate(a: ProjectionAssumptions) {
    if (a.rateKind === 'INDEXED') return ((a.indexerAnnualRate ?? 0) * a.expectedRate) / 100;
    return a.periodicity === 'ANNUAL' ? a.expectedRate : Math.expm1(12 * Math.log1p(a.expectedRate / 100)) * 100;
}
export function projectInvestment(a: Assumptions, start: string, dates: string[]): Result | Failure {
    if (!a) return failure('Premissas insuficientes ou inválidas');
    const from = timestamp(start);
    if (
        !Number.isFinite(from) ||
        iso(from) !== start ||
        !dates.length ||
        dates.length > 600 ||
        dates.some(
            (d, i) =>
                !Number.isFinite(timestamp(d)) || iso(timestamp(d)) !== d || d < start || (i > 0 && d <= dates[i - 1]),
        )
    )
        return failure('Horizonte inválido');
    // Assumptions saved earlier stay valid: the balance is rolled forward from the
    // reference date to the start, then the projection is rebased there.
    if (a.referenceDate > start) return failure('Data de referência posterior ao início da projeção');
    const origin = timestamp(a.referenceDate);
    if (a.rateKind === 'INDEXED' && (a.periodicity !== 'ANNUAL' || a.expectedRate < 0))
        return failure('Informe o percentual anual não negativo do indexador');
    const rate = annualRate(a);
    if (!Number.isFinite(rate) || rate <= -100) return failure('Taxa efetiva inválida');
    const maturity = a.maturityDate ? timestamp(a.maturityDate) : Infinity;
    const end = timestamp(dates[dates.length - 1]);
    if (end > maturity && a.reinvestmentAnnualRate === null)
        return failure('Informe a hipótese de reinvestimento após o vencimento');
    const flows = a.flows.filter((f) => timestamp(f.date) <= end);
    const events = [
        ...new Set([
            origin,
            from,
            ...dates.map(timestamp),
            ...flows.map((f) => timestamp(f.date)),
            ...(maturity > origin && maturity < end ? [maturity] : []),
        ]),
    ].sort((x, y) => x - y);
    let balance = Number(a.initialBalanceInCents),
        baseline = balance,
        deposits = 0,
        withdrawals = 0,
        previous = origin;
    const points: Point[] = [];
    const gross = a.costsAndTaxes === 'GROSS';
    for (const date of events) {
        // ACT/365 effective annual compounding, split at cashflows and maturity.
        const years = (date - previous) / day / 365;
        const effective = previous >= maturity ? (a.reinvestmentAnnualRate ?? rate) : rate;
        balance *= Math.exp(Math.log1p(effective / 100) * years);
        if (!gross) balance *= Math.exp(Math.log1p(-(a.annualCostRate ?? 0) / 100) * years);
        if (date === from) {
            // Rebase: from here on, gains, deposits and withdrawals count from the start date.
            baseline = Math.round(balance);
            deposits = 0;
            withdrawals = 0;
        }
        for (const flow of flows.filter((f) => timestamp(f.date) === date)) {
            const amount = Number(flow.amountInCents);
            if (flow.type === 'DEPOSIT') {
                balance += amount;
                baseline += amount;
                deposits += amount;
            } else {
                if (amount > balance + 1e-7) return failure('Resgate superior ao saldo projetado');
                balance -= amount;
                baseline -= amount;
                withdrawals += amount;
            }
        }
        if (![balance, baseline, deposits, withdrawals].every(safe)) return failure('Valor fora do limite de cálculo');
        if (dates.includes(iso(date))) {
            // Illustrative tax on positive cumulative gain at each reporting date, not a tax ledger.
            const tax = gross ? 0 : (Math.max(0, balance - baseline) * (a.gainTaxRate ?? 0)) / 100;
            const projected = Math.round(balance - tax);
            points.push({ date: iso(date), projected, baseline, deposits, withdrawals, gain: projected - baseline });
        }
        previous = date;
    }
    return { points, gross };
}
export function projectPortfolio(items: { id: string; assumptions: Assumptions }[], start: string, dates: string[]) {
    const excluded: { id: string; reason: string }[] = [];
    const included: string[] = [];
    let gross = false;
    let points: Point[] = [];
    for (const item of items) {
        const result = projectInvestment(item.assumptions, start, dates);
        if ('reason' in result) {
            excluded.push({ id: item.id, reason: result.reason });
            continue;
        }
        const next = points.length
            ? points.map((p, i) => {
                  const q = result.points[i];
                  return {
                      date: p.date,
                      projected: p.projected + q.projected,
                      baseline: p.baseline + q.baseline,
                      deposits: p.deposits + q.deposits,
                      withdrawals: p.withdrawals + q.withdrawals,
                      gain: p.gain + q.gain,
                  };
              })
            : result.points;
        if (next.some((p) => ![p.projected, p.baseline, p.deposits, p.withdrawals, p.gain].every(safe))) {
            excluded.push({ id: item.id, reason: 'Total fora do limite de cálculo' });
            continue;
        }
        points = next;
        included.push(item.id);
        gross ||= result.gross;
    }
    return { points, included, excluded, total: items.length, gross };
}
