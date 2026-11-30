import { AppShell } from '@/components/layout/app-shell';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getCategoryBudgetReport } from '@/modules/budgets/service';
import { previousBudgetPeriod } from '@/modules/budgets/carryover';
import { BudgetOverview } from '@/components/budgets/overview';

export const dynamic = 'force-dynamic';
export default async function BudgetsPage({searchParams}:{searchParams:Promise<{period?:string}>}){
    const session=await auth();
    if(!session?.user?.id)redirect('/sign-in');
    const {period:requested}=await searchParams;
    const period=requested&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested)?requested:new Date().toISOString().slice(0,7);
    const previous=previousBudgetPeriod(period);
    const [report,previousReport,saved]=await Promise.all([
        getCategoryBudgetReport(prisma,session.user.id,period),
        getCategoryBudgetReport(prisma,session.user.id,previous),
        prisma.categoryBudget.findMany({where:{userId:session.user.id,period:{in:[period,previous]}},select:{categoryId:true,period:true,limitInCents:true}})
    ]);
    const limits=new Map(saved.map(b=>[b.period+':'+b.categoryId,b.limitInCents]));
    const prior=new Map(previousReport.categories.map(c=>[c.categoryId,c.spentInCents]));
    const rows=report.categories.map(c=>{
        const limit=limits.get(period+':'+c.categoryId)??null;
        const old=limits.get(previous+':'+c.categoryId),spent=prior.get(c.categoryId);
        const simulated=limit!==null&&old!==undefined&&spent!==undefined?limit+(old>spent?old-spent:BigInt(0)):null;
        return {id:c.categoryId,name:c.name,spent:c.spentInCents.toString(),limit:limit?.toString()??null,simulated:simulated?.toString()??null};
    });
    return <AppShell><BudgetOverview key={period} period={period} rows={rows}/></AppShell>;
}
