'use client';

import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@erikacarvalho/react/Select';
import { Button } from '@/components/ecds-v1/compat';
import styles from '@/app/investments/page.module.css';

export function InvestmentFilters({filters,institutions,size}: {filters:{q?:string;type?:string;institution?:string;status?:string;sort?:string};institutions:string[];size:number}) {
    return (
        <form key={JSON.stringify(filters)} action="/investments" className={styles.filters}>
                    <Input name="q" label="Buscar" defaultValue={filters.q??''} preventValidation />
                    <Select name="type" label="Tipo" defaultValue={filters.type??''} options={[{value:'',label:'Todos'},...['Renda Fixa','Tesouro Direto','Renda Variável','Outros'].map(t=>({value:t,label:t}))]} />
                    <Select name="institution" label="Instituição" defaultValue={filters.institution??''} options={[{value:'',label:'Todas'},...institutions.map(t=>({value:t,label:t}))]} />
                    <Select name="status" label="Status" defaultValue={filters.status??''} options={[{value:'',label:'Todos'},...['Ativo','Vencendo','Vencido','Arquivado'].map(t=>({value:t,label:t}))]} />
                    <Select name="sort" label="Ordenar por" defaultValue={filters.sort??'name'} options={[{value:'name',label:'Nome'},{value:'balance',label:'Saldo'},{value:'valuation',label:'Data da avaliação'}]} /><Select name="size" label="Itens por página" defaultValue={String(size)} options={['10','25','50'].map(value=>({value,label:value}))} /><Button type="submit">Aplicar filtros</Button>
                </form>
    );
}
