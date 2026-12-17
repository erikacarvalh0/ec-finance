import { NextRequest } from 'next/server';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { prisma } from '@/lib/prisma';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { summarizeAnnualCashflow } from '@/modules/reports/annual';
import { csvResponse, formatAnnualCashflowCsv, parseAnnualExportYears } from '@/modules/reports/csv';

/** "Comparativo anual" as CSV: one row per year, all categories. */
export async function GET(request: NextRequest) {
    let userId: string;
    try {
        userId = await requireCurrentUserId();
    } catch (error) {
        return toErrorResponse(error);
    }

    const params = request.nextUrl.searchParams;
    let years: ReturnType<typeof parseAnnualExportYears>;
    try {
        years = parseAnnualExportYears(params.get('from') ?? '', params.get('to') ?? '');
    } catch {
        return Response.json({ error: 'Invalid annual reporting years' }, { status: 400 });
    }

    const count = (years.last - years.first + 1) * 12;
    const months = await getUserMonthlyCashflowReport(prisma, userId, new Date(Date.UTC(years.first, 0, 1)), count);
    const annual = Array.from({ length: years.last - years.first + 1 }, (_, i) => years.first + i).map((year) =>
        summarizeAnnualCashflow(
            year,
            months.filter((month) => month.period.startsWith(`${year}-`)),
        ),
    );

    const name = years.first === years.last ? `${years.first}` : `${years.first}-${years.last}`;
    return csvResponse(formatAnnualCashflowCsv(annual), `comparativo-anual-${name}.csv`);
}
