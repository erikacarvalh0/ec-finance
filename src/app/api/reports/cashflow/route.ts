import { NextRequest } from 'next/server';
import { requireCurrentUserId } from '@/lib/auth/require-user';
import { toErrorResponse } from '@/lib/error-response';
import { prisma } from '@/lib/prisma';
import { getUserMonthlyCashflowReport } from '@/modules/reports/monthly';
import { csvResponse, formatCashflowCsv } from '@/modules/reports/csv';
import { parseReportMonthRange } from '@/modules/reports/filters';

/** "Dados do período" as CSV: the months and category applied on the reports page. */
export async function GET(request: NextRequest) {
    let userId: string;
    try {
        userId = await requireCurrentUserId();
    } catch (error) {
        return toErrorResponse(error);
    }

    const params = request.nextUrl.searchParams;
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    let range: ReturnType<typeof parseReportMonthRange>;
    try {
        range = parseReportMonthRange({ from, to });
    } catch {
        return Response.json({ error: 'Invalid reporting period' }, { status: 400 });
    }

    const category = params.get('category') || undefined;
    if (category !== undefined && category !== 'uncategorized') {
        const ownedCategory = await prisma.category.findFirst({
            where: { id: category, userId },
            select: { id: true },
        });
        if (!ownedCategory) {
            return Response.json({ error: 'Category not found' }, { status: 404 });
        }
    }
    const months = await getUserMonthlyCashflowReport(prisma, userId, range.from, range.count, category);

    return csvResponse(formatCashflowCsv(months), `relatorio-${from === to ? from : `${from}-a-${to}`}.csv`);
}
