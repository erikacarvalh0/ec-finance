import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { assumptionsSchema, scenarioSchema } from '@/modules/investments/projection-assumptions';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, { params }: Context) {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { id } = await params;
    const userId = session.user.id;
    if (!(await prisma.investment.findFirst({ where: { id, userId }, select: { id: true } })))
        return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
    return NextResponse.json(
        await prisma.investmentProjectionAssumption.findMany({
            where: { investmentId: id, userId },
            select: { scenario: true, assumptions: true, updatedAt: true },
        }),
    );
}
export async function PUT(request: Request, { params }: Context) {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    const { id } = await params;
    const userId = session.user.id;
    if (!(await prisma.investment.findFirst({ where: { id, userId }, select: { id: true } })))
        return NextResponse.json({ error: 'Não encontrado' }, { status: 404 });
    const body = await request.json().catch(() => null);
    const scenario = scenarioSchema.safeParse(body?.scenario);
    const assumptions = assumptionsSchema.safeParse(body?.assumptions);
    if (!scenario.success || !assumptions.success)
        return NextResponse.json(
            { error: 'Premissas inválidas', issues: assumptions.success ? [] : assumptions.error.issues },
            { status: 400 },
        );
    const key = { investmentId: id, userId, scenario: scenario.data };
    const saved = await prisma.investmentProjectionAssumption.upsert({
        where: { investmentId_userId_scenario: key },
        create: { ...key, assumptions: assumptions.data },
        update: { assumptions: assumptions.data },
    });
    return NextResponse.json(saved);
}
