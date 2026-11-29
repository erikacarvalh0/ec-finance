import { Button } from '@/components/ecds-v1/compat';
import { Page } from '@/components/Page';
import { redirect } from 'next/navigation';
import { Card } from '@/components/ecds-v1/compat';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { listInvestments } from '@/modules/finance/service';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { summarizeInvestmentPortfolio } from '@/modules/investments/portfolio';
import { summarizePortfolioMonthlyHistory } from '@/modules/investments/portfolio-history';

import { InvestmentRegistrationDialog } from '@/components/InvestmentRegistration/Dialog';
import Link from 'next/link';
import styles from './page.module.css';

const money = (value: bigint) => new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'}).format(Number(value)/100);

export const dynamic = 'force-dynamic';

export default async function InvestmentsPage({searchParams}: {searchParams: Promise<{period?:string;type?:string;institution?:string;status?:string; q?:string; page?:string; size?:string; sort?:string}>}) {
    const session = await auth();

    if (!session?.user?.id) {
        redirect('/sign-in');
    }

    const now = new Date();
    const investments = (await listInvestments(prisma, session.user.id)).map(i => ({...i, snapshots: i.snapshots.filter(s => s.recordedAt <= now), cashflows: i.cashflows.filter(c => c.occurredAt <= now)}));
    const portfolio = summarizeInvestmentPortfolio(investments);
    const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const portfolioHistory = summarizePortfolioMonthlyHistory(
        investments, historyStart.getUTCFullYear(), historyStart.getUTCMonth() + 1, 6,
    );

    const filters = await searchParams;
    const institutions = [...new Set(investments.flatMap(i=>i.institution ? [i.institution] : []))].sort();
    const start = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-11,1));
    const status = (i: typeof investments[number]) => i.archivedAt ? 'Arquivado' : !i.maturityAt ? 'Ativo' : i.maturityAt < new Date(now.toISOString().slice(0,10)) ? 'Vencido' : i.maturityAt.getTime()-now.getTime() <= 30*86400000 ? 'Vencendo' : 'Ativo';
    const visible = investments.filter(i=>(!filters.q||`${i.name} ${i.product??''}`.toLocaleLowerCase('pt-BR').includes(filters.q.toLocaleLowerCase('pt-BR')))&&(!filters.type||i.type===filters.type)&&(!filters.institution||i.institution===filters.institution)&&(!filters.status||status(i)===filters.status));
    const latest = (i: typeof investments[number]) => i.snapshots.reduce<typeof i.snapshots[number] | null>((a,v)=>!a||v.recordedAt>a.recordedAt?v:a,null);
    visible.sort((a,b)=>{const av=latest(a),bv=latest(b); if(filters.sort==='balance') return av&&bv?(av.amountInCents===bv.amountInCents?0:av.amountInCents>bv.amountInCents?-1:1):av?-1:bv?1:0; if(filters.sort==='valuation') return (bv?.recordedAt.getTime()??0)-(av?.recordedAt.getTime()??0); return a.name.localeCompare(b.name,'pt-BR');});
    const flows = investments.flatMap(i=>i.cashflows).filter(c=>c.occurredAt>=start);
    const sum = (type:string) => flows.filter(c=>c.type===type).reduce((total,c)=>total+c.amountInCents,BigInt(0));
    const size = [10,25,50].includes(Number(filters.size)) ? Number(filters.size) : 10;
    const pages = Math.max(1,Math.ceil(visible.length/size));
    const page = Math.min(pages,Math.max(1,Math.floor(Number(filters.page)||1)));
    const href = (p:number) => '/investments?'+new URLSearchParams({...Object.fromEntries(Object.entries(filters).filter(([,v])=>typeof v==='string')) as Record<string,string>,page:String(p),size:String(size)}).toString();
    return (
        <Page>
            <div className={`finance-page ${styles.investments}`}>
            <header className={styles.header}><div><h1>Investimentos</h1><p>Acompanhe sua carteira e simule resultados futuros.</p></div><InvestmentRegistrationDialog institutions={institutions}/></header>
            <section className={styles.metrics} aria-label="Indicadores de investimentos">
                {[
                    [portfolio.unvaluedCount?'Patrimônio parcial':'Patrimônio informado',portfolio.valuedCount?money(portfolio.totalInCents):'—',`Saldos disponíveis para ${portfolio.valuedCount} de ${investments.length} investimentos.`,'◈'],
                    ['Aportes no período',money(sum('DEPOSIT')),'Últimos 12 meses','↗'],
                    ['Resgates no período',money(sum('WITHDRAWAL')),'Últimos 12 meses','↘'],
                    ['Investimentos ativos',String(investments.filter(i=>!i.archivedAt).length),'Não arquivados','◎'],
                ].map(([label,value,detail,icon])=><article key={label} className={styles.metric}><span className={styles.icon} aria-hidden="true">{icon}</span><div><h2>{label}</h2><strong>{value}</strong><small>{detail}</small></div></article>)}
            </section>
            <section className={styles.panel}><h2>Carteira de investimentos</h2>
                <form action="/investments" className={styles.filters}>
                    <label>Buscar<input name="q" defaultValue={filters.q??''} placeholder="Nome ou produto"/></label>
                    <label>Tipo<select name="type" defaultValue={filters.type??''}><option value="">Todos</option>{['Renda Fixa','Tesouro Direto','Renda Variável','Outros'].map(t=><option key={t}>{t}</option>)}</select></label>
                    <label>Instituição<select name="institution" defaultValue={filters.institution??''}><option value="">Todas</option>{institutions.map(t=><option key={t}>{t}</option>)}</select></label>
                    <label>Status<select name="status" defaultValue={filters.status??''}><option value="">Todos</option>{['Ativo','Vencendo','Vencido','Arquivado'].map(t=><option key={t}>{t}</option>)}</select></label>
                    <label>Ordenar por<select name="sort" defaultValue={filters.sort??"name"}><option value="name">Nome</option><option value="balance">Saldo</option><option value="valuation">Data da avaliação</option></select></label><label>Itens por página<select name="size" defaultValue={size}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</select></label><Button type="submit">Aplicar filtros</Button>
                </form>
                <div className={styles.scroll}><table><thead><tr>{['Nome / produto','Tipo','Instituição','Último saldo','Avaliado em','Participação','Status','Ações'].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead><tbody>{visible.slice((page-1)*size,page*size).map(i=>{const p=summarizeInvestmentPerformance(i.snapshots,i.cashflows);return <tr key={i.id}><td><Link href={'/investments/'+i.id}><strong>{i.name}</strong></Link><small className={styles.product}>{i.product}</small></td><td><span className={styles.badge} data-type={i.type}>{i.type??'Não informado'}</span></td><td>{i.institution??'—'}</td><td>{p.currentBalanceInCents===null?'—':money(p.currentBalanceInCents)}</td><td>{i.snapshots.reduce<Date|null>((latest,s)=>!latest||s.recordedAt>latest?s.recordedAt:latest,null)?.toLocaleDateString('pt-BR',{timeZone:'UTC'})??'—'}</td><td>{p.currentBalanceInCents!==null&&portfolio.totalInCents>BigInt(0)?(Number(p.currentBalanceInCents)*100/Number(portfolio.totalInCents)).toFixed(2)+'%':'—'}</td><td><span className={styles.badge} data-status={status(i)}>{status(i)}</span></td><td><details className={styles.menu}><summary aria-label={'Ações de '+i.name}>⋯</summary><div>{[['evolution','Ver detalhes'],['valuations','Atualizar saldo'],['movements','Registrar movimentação'],['edit','Editar'],['archive',i.archivedAt?'Restaurar':'Arquivar']].map(([tab,label])=><Link key={tab} href={'/investments/'+i.id+'?tab='+tab}>{label}</Link>)}</div></details></td></tr>})}</tbody></table></div>
                {pages>1&&<nav aria-label="Paginação">{page>1&&<Link href={href(page-1)}>Anterior</Link>} <span>Página {page} de {pages}</span> {page<pages&&<Link href={href(page+1)}>Próxima</Link>}</nav>}
                {!visible.length&&<p>Nenhum investimento encontrado.</p>}
            </section>
            <Card padding="lg">
                <h2>Evolução patrimonial estimada</h2>
                <p>Última avaliação disponível até o fim de cada mês. Meses sem nova avaliação reutilizam o último saldo conhecido.</p>
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr><th>Mês</th><th>Patrimônio estimado</th><th>Com avaliação</th><th>Sem avaliação</th></tr>
                        </thead>
                        <tbody>
                            {portfolioHistory.map((month) => (
                                <tr key={month.period}>
                                    <td>{month.period}</td>
                                    <td>{month.valuedCount > 0
                                        ? `R$ ${(Number(month.totalInCents) / 100).toFixed(2)}`
                                        : 'Sem dados'}</td>
                                    <td>{month.valuedCount}</td>
                                    <td>{month.unvaluedCount}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p>Valores estimados com avaliações manuais; não representam cotações históricas sincronizadas.</p>
            </Card>
            {investments.length === 0 && (
                <p>Cadastre sua primeira caixinha ou outro investimento.</p>
            )}
            </div>
        </Page>
    );
}
