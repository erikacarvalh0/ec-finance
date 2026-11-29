'use client';
import { useState,useRef,useEffect,type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button,Input,Select } from '@/components/ecds-v1/compat';
import { CardSettingsForm } from './card-forms';
import { CardLimitForm } from './card-limit-form';
import styles from '@/app/cards/page.module.css';
type Card={id:string;name:string;closingDay:number|null;dueDay:number|null;creditLimitInCents:string|null;estimate?:{used:string;available:string}|null};
export function CardsManager({cards,month,selected,children}:{cards:Card[];month:string;selected:string[];children:ReactNode}){
 const router=useRouter(),[search,setSearch]=useState(''),[filterSearch,setFilterSearch]=useState(''),[ids,setIds]=useState(selected),[period,setPeriod]=useState(month),[size,setSize]=useState(10),[page,setPage]=useState(1),[editing,setEditing]=useState<Card|'new'|null>(null);
 const filtered=cards.filter(c=>c.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),pages=Math.max(1,Math.ceil(filtered.length/size)),current=Math.min(page,pages);
 function apply(values:string[]){const q=new URLSearchParams({month:period});values.forEach(id=>q.append('cardId',id));router.push('/cards?'+q);}
 return <><header className={styles.header}><div><h1>Cartões e faturas</h1><p>Organize seus cartões, acompanhe as faturas e consulte as compras vinculadas.</p></div><Button onClick={()=>setEditing('new')}>+ Novo cartão</Button></header>
 <section className={styles.filters}><label>Competência<Input type="month" lang="pt-BR" value={period} onChange={e=>setPeriod(e.target.value)}/></label><details><summary>Cartões: {ids.length?ids.length+' selecionado(s)':'Todos'}</summary><label>Buscar cartão<Input value={filterSearch} onChange={e=>setFilterSearch(e.target.value)}/></label><Button variant="secondary" onClick={()=>setIds([])}>Todos os cartões</Button>{cards.filter(c=>c.name.toLowerCase().includes(filterSearch.toLowerCase())).map(c=><label key={c.id} className={styles.check}><Input type="checkbox" checked={ids.includes(c.id)} onChange={e=>setIds(old=>e.target.checked?[...old,c.id]:old.filter(id=>id!==c.id))}/>{c.name} · {c.id.slice(-6)}</label>)}</details><Button onClick={()=>apply(ids)}>Aplicar filtros</Button></section>
 {children}
 <section className={styles.card}><h2>Meus cartões</h2><div className={styles.filters}><label>Buscar cartão<Input value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><label>Itens por página<Select value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1);}}>{[10,25,50].map(n=><option key={n}>{n}</option>)}</Select></label></div>
 {!filtered.length?<p>{cards.length?'Nenhum cartão encontrado.':'Nenhum cartão cadastrado.'}</p>:<div className={styles.scroll}><table><thead><tr><th>Cartão</th><th>Fechamento</th><th>Vencimento</th><th>Limite informado</th><th>Ações</th></tr></thead><tbody>{filtered.slice((current-1)*size,current*size).map(c=><tr key={c.id}><td>{c.name}<small className={styles.identifier}>ID {c.id.slice(-6)}</small></td><td>{c.closingDay??'Não informado'}</td><td>{c.dueDay??'Não informado'}</td><td className={styles.amount}>{c.creditLimitInCents===null?'Não informado':new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(c.creditLimitInCents)/100)}{c.estimate&&<><small className={styles.identifier}>Uso estimado: {new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(c.estimate.used)/100)}</small><small className={styles.identifier}>Disponível estimado: {new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(c.estimate.available)/100)}</small></>}</td><td><details><summary aria-label={'Ações de '+c.name}>…</summary><Button variant="ghost" onClick={()=>{setIds([c.id]);apply([c.id]);}}>Ver faturas</Button><Button variant="ghost" onClick={()=>setEditing(c)}>Editar</Button></details></td></tr>)}</tbody></table></div>}
 {pages>1&&<nav className={styles.pagination} aria-label="Paginação dos cartões"><Button disabled={current===1} onClick={()=>setPage(current-1)}>Anterior</Button><span>{current} de {pages}</span><Button disabled={current===pages} onClick={()=>setPage(current+1)}>Próxima</Button></nav>}</section>
 {editing&&<CardDialog card={editing==='new'?undefined:editing} close={()=>setEditing(null)}/>}</>;
}
function CardDialog({card,close}:{card?:Card;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);const [dirty,setDirty]=useState(false);
 useEffect(()=>{ref.current?.showModal();},[]);
 const dismiss=()=>{if(!dirty||window.confirm('Descartar alterações não salvas?'))close();};
 return <dialog ref={ref} className={styles.dialog} aria-labelledby="card-dialog-title" onCancel={e=>{e.preventDefault();dismiss();}}><header className={styles.header}><h2 id="card-dialog-title">{card?'Editar cartão':'Novo cartão'}</h2><Button aria-label="Fechar" variant="ghost" onClick={dismiss}>×</Button></header><div onChange={()=>setDirty(true)}><CardSettingsForm card={card}/>{card&&<CardLimitForm cardId={card.id} currentLimit={card.creditLimitInCents}/>}</div></dialog>;
}
