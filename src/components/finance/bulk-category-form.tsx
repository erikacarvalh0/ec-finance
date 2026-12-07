'use client';

import { useState } from 'react';
import { Button, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';
import { categoryOptions, NO_CATEGORY_OPTION } from './select-options';

type Row = { id: string; description: string; categoryId: string | null };
type Category = { id: string; name: string };

export function BulkCategoryForm({ rows, categories }: { rows: Row[]; categories: Category[] }) {
    const [ids, setIds] = useState<string[]>([]);
    const [categoryId, setCategoryId] = useState('');
    const [preview, setPreview] = useState<Row[] | null>(null);
    const submit = useSubmitAction();

    function reclassify(isPreview: boolean) {
        return submit.run(
            async () => {
                const response = await sendJson('/api/expenses/bulk-category', {
                    body: { ids, categoryId: categoryId || null, preview: isPreview },
                    errorMessage: 'Não foi possível reclassificar as despesas.',
                    preferApiError: false,
                });
                const data = await response.json();

                if (isPreview) {
                    setPreview(data.rows);
                    return;
                }

                setIds([]);
                setPreview(null);
                return 'Despesas atualizadas.';
            },
            { refresh: !isPreview },
        );
    }

    return (
        <section aria-label="Reclassificação em massa">
            <h3>Reclassificar despesas deste mês</h3>
            <fieldset disabled={submit.pending} onChange={submit.clear}>
                <legend>Selecionar despesas</legend>
                {rows.map((row) => (
                    <label key={row.id}>
                        <input
                            type="checkbox"
                            checked={ids.includes(row.id)}
                            onChange={(event) => {
                                setIds((old) =>
                                    event.target.checked ? [...old, row.id] : old.filter((id) => id !== row.id),
                                );
                                setPreview(null);
                            }}
                        />{' '}
                        {row.description}
                    </label>
                ))}
                <Select
                    name="categoryId"
                    label="Nova categoria"
                    options={[NO_CATEGORY_OPTION, ...categoryOptions(categories)]}
                    value={categoryId}
                    onValueChange={(value) => {
                        setCategoryId(value);
                        setPreview(null);
                    }}
                    disabled={submit.pending}
                />
                <Button type="button" variant="secondary" disabled={!ids.length} onClick={() => void reclassify(true)}>
                    Visualizar alterações
                </Button>
                {preview && (
                    <>
                        <p>
                            Alterar {preview.length} despesas para{' '}
                            {categories.find((item) => item.id === categoryId)?.name ?? 'Sem categoria'}?
                        </p>
                        <ul>
                            {preview.map((row) => (
                                <li key={row.id}>{row.description}</li>
                            ))}
                        </ul>
                        <Button type="button" onClick={() => void reclassify(false)}>
                            Confirmar reclassificação
                        </Button>
                    </>
                )}
            </fieldset>
            <p role="status">{submit.error}</p>
            <FormFeedback message={submit.success} />
        </section>
    );
}
