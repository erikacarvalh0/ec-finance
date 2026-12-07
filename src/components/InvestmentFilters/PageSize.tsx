'use client';

import { useRouter } from 'next/navigation';
import { Select } from '@/components/ecds-v1/compat';
import { PAGE_SIZE_OPTIONS } from '@/components/finance/select-options';

export function InvestmentPageSize({ size, query }: { size: number; query: string }) {
    const router = useRouter();

    return (
        <Select
            name="size"
            label="Itens por página"
            value={String(size)}
            options={PAGE_SIZE_OPTIONS}
            onValueChange={(value) => {
                const params = new URLSearchParams(query);
                params.set('size', value);
                params.set('page', '1');
                router.push('/investments?' + params.toString());
            }}
        />
    );
}
