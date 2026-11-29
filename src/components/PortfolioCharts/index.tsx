'use client';
import { Select } from '@erikacarvalho/react/Select';
import { Accordion } from '@erikacarvalho/react/Accordion';
import { useState } from 'react';
import type { portfolioCharts } from '@/modules/investments/portfolio-charts';
import styles from './index.module.css';
const money=(v:string)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(v)/100);
const label=(p:string)=>new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(p+'-01T00:00:00Z'));
export function PortfolioCharts({data}:{data:ReturnType<typeof portfolioCharts>}) {
    const [period,setPeriod]=useState('6');
    const [group,setGroup]=useState<'types'|'institutions'>('types');
    const [active,setActive]=useState<number|null>(null);
    const rows=period==='all'?data.history:data.history.slice(-Number(period));
    const max=Math.max(1,...rows.map(r=>Number(r.total)));
    const x=(i:number)=>80+i*520/Math.max(1,rows.length-1);
    const y=(v:string)=>220-190*Number(v)/max;
    const sufficient=rows.filter(r=>r.known>0&&r.known>r.carried).length>=2;
    const dist=data[group];
    let offset=0;
    return <section className={styles.grid} aria-label="Gráficos da carteira">
        <article className={styles.panel}>
            <header><h2>Evolução patrimonial</h2><Select name="portfolio-period" label="Período" defaultValue={period} options={[{value:"6",label:"6 meses"},{value:"12",label:"12 meses"},{value:"all",label:"Todo o período"}]} onValueChange={value=>{setPeriod(value);setActive(null);}} /></header>
            {sufficient?<><svg viewBox="0 0 640 260" role="group" aria-label="Evolução patrimonial estimada">
                {[0,1,2,3,4].map(i=><g key={i}><line x1="80" x2="600" y1={220-i*47.5} y2={220-i*47.5} className={styles.gridline}/><text x="72" y={224-i*47.5} textAnchor="end">{money(String(max*i/4))}</text></g>)}
                {rows.map((r,i)=>i>0&&r.known>0&&rows[i-1].known>0?<line key={r.period} x1={x(i-1)} x2={x(i)} y1={y(rows[i-1].total)} y2={y(r.total)} className={styles.line} strokeDasharray={r.carried||rows[i-1].carried?'6 4':undefined}/>:null)}
                {rows.map((r,i)=><g key={r.period}>{(i===0||i===rows.length-1||i%Math.ceil(rows.length/6)===0)&&<text x={x(i)} y="245" textAnchor="middle">{label(r.period)}</text>}{r.known>0&&<circle tabIndex={0} role="button" aria-label={label(r.period)+': '+money(r.total)+', '+r.known+' de '+r.eligible+' avaliações, '+r.carried+' reaproveitadas'} cx={x(i)} cy={y(r.total)} r="5" className={styles.point} onFocus={()=>setActive(i)} onMouseEnter={()=>setActive(i)} onClick={()=>setActive(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setActive(i);}}}><title>{label(r.period)} · {money(r.total)} · {r.known}/{r.eligible} · {r.carried} reaproveitadas</title></circle>}</g>)}
            </svg>{active!==null&&rows[active]&&<p role="status">{label(rows[active].period)} · Patrimônio estimado: {money(rows[active].total)} · {rows[active].known} de {rows[active].eligible} investimentos com saldo · {rows[active].carried} reaproveitados.</p>}</>:<p>Registre avaliações em pelo menos dois meses diferentes para acompanhar a evolução patrimonial.</p>}
            <p>Valores informados, não cotações em tempo real. Linha tracejada: saldos reaproveitados. Aportes e resgates também alteram o patrimônio.</p>
            <div className={styles.coverage}><Accordion title="Consultar cobertura mensal" hasArrow defaultOpen><div className={styles.scroll}><table><thead><tr><th>Mês</th><th>Patrimônio estimado</th><th>Cobertura</th><th>Reaproveitados</th></tr></thead><tbody>{rows.map(r=><tr key={r.period}><td>{label(r.period)}</td><td>{r.known?money(r.total):'Sem dados'}</td><td>{r.known}/{r.eligible}</td><td>{r.carried}</td></tr>)}</tbody></table></div></Accordion></div>
        </article>
        <article className={styles.panel}>
            <header><h2>Distribuição da carteira</h2><Select name="portfolio-group" label="Agrupar por" defaultValue={group} options={[{value:"types",label:"Tipo"},{value:"institutions",label:"Instituição"}]} onValueChange={value=>setGroup(value==="institutions"?"institutions":"types")} /></header>
            {Number(dist.total)>0?<><svg viewBox="0 0 200 200" className={styles.donut} role="img" aria-label="Distribuição dos saldos conhecidos">{dist.rows.map((r,i)=>{const start=offset;offset+=r.percent;return <circle key={r.name} cx="100" cy="100" r="75" fill="none" strokeWidth="28" pathLength="100" strokeDasharray={r.percent+' '+(100-r.percent)} strokeDashoffset={-start} transform="rotate(-90 100 100)" className={styles['slice'+i]}><title>{r.name}: {money(r.value)}</title></circle>;})}<text x="100" y="96" textAnchor="middle">Total conhecido</text><text x="100" y="114" textAnchor="middle">{money(dist.total)}</text></svg><ul className={styles.legend}>{dist.rows.map((r,i)=><li key={r.name}><span className={styles['swatch'+i]}/><span>{r.name}</span><strong>{money(r.value)} · {r.percent.toLocaleString('pt-BR',{maximumFractionDigits:1})}%</strong></li>)}</ul></>:<p>Informe saldos positivos para visualizar a distribuição da carteira.</p>}
            <p>Saldos disponíveis para {dist.known} de {dist.count} investimentos. A distribuição considera apenas valores conhecidos.</p>
        </article>
    </section>;
}
