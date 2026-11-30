'use client';

import { useRouter } from 'next/navigation';
import { Select } from '@/components/ecds-v1/compat';

export function InvestmentPageSize({ size, query }: { size: number; query: string }) {
    const router = useRouter();

    return (
        <label>
            Itens por página
            <Select value={String(size)} onChange={event => {
                const params = new URLSearchParams(query);
                params.set('size', event.target.value);
                params.set('page', '1');
                router.push('/investments?' + params.toString());
            }}>
                {[10, 25, 50].map(value => <option key={value} value={value}>{value}</option>)}
            </Select>
        </label>
    );
}
