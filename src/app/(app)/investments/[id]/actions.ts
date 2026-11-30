'use server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
const metadata=z.object({name:z.string().trim().min(1).max(120),type:z.string().trim().max(120),institution:z.string().trim().max(120),product:z.string().trim().max(120),contractedRate:z.string().trim().max(120)});
export async function manageInvestment(id:string,form:FormData){
    const session=await auth();
    if(!session?.user?.id) throw new Error('Não autorizado');
    const action=form.get('action');
    const where={id,userId:session.user.id};
    if(action==='archive'||action==='restore'){
        const result=await prisma.investment.updateMany({where,data:{archivedAt:action==='archive'?new Date():null}});
        if(!result.count) throw new Error('Investimento não encontrado');
    }else if(action==='edit'){
        const data=metadata.parse(Object.fromEntries(form));
        const result=await prisma.investment.updateMany({where,data:{name:data.name,type:data.type||null,institution:data.institution||null,product:data.product||null,contractedRate:data.contractedRate||null}});
        if(!result.count) throw new Error('Investimento não encontrado');
    }else throw new Error('Ação inválida');
    revalidatePath('/investments');
    revalidatePath('/investments/'+id);
    redirect('/investments/'+id);
}
