'use client';

import { useState } from 'react';
import { Button, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';
import { DataTable } from '@/components/data-table';
import kit from '@/components/form-kit/fields.module.css';
import styles from './bulk-category-form.module.css';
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

    const categoryName = (id: string | null) =>
        categories.find((item) => item.id === id)?.name ?? NO_CATEGORY_OPTION.label;
    const allSelected = rows.length > 0 && ids.length === rows.length;

    return (
        <section aria-label="Reclassificação em massa" className={styles.bulk}>
            <p className={styles.intro}>Selecione as despesas deste mês e escolha a nova categoria.</p>
            <fieldset disabled={submit.pending} onChange={submit.clear} className={[kit.plain, styles.body].join(' ')}>
                <legend className="visually-hidden">Selecionar despesas</legend>
                <DataTable label="Despesas do mês">
                    <thead>
                        <tr>
                            <th scope="col" className={styles.check}>
                                <input
                                    type="checkbox"
                                    aria-label="Selecionar todas"
                                    checked={allSelected}
                                    onChange={(event) => {
                                        setIds(event.target.checked ? rows.map((row) => row.id) : []);
                                        setPreview(null);
                                    }}
                                />
                            </th>
                            <th scope="col">Descrição</th>
                            <th scope="col">Categoria atual</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.id}>
                                <td className={styles.check}>
                                    <input
                                        type="checkbox"
                                        aria-label={row.description}
                                        checked={ids.includes(row.id)}
                                        onChange={(event) => {
                                            setIds((old) =>
                                                event.target.checked
                                                    ? [...old, row.id]
                                                    : old.filter((id) => id !== row.id),
                                            );
                                            setPreview(null);
                                        }}
                                    />
                                </td>
                                <td>{row.description}</td>
                                <td>{categoryName(row.categoryId)}</td>
                            </tr>
                        ))}
                    </tbody>
                </DataTable>
                <div className={[kit.fields, kit.two, styles.controls].join(' ')}>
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
                    <div className={kit.actions}>
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={!ids.length}
                            onClick={() => void reclassify(true)}
                        >
                            Visualizar alterações
                        </Button>
                    </div>
                </div>
                {preview && (
                    <div className={styles.preview}>
                        <p>
                            Alterar {preview.length} {preview.length === 1 ? 'despesa' : 'despesas'} para{' '}
                            {categoryName(categoryId || null)}?
                        </p>
                        <ul>
                            {preview.map((row) => (
                                <li key={row.id}>{row.description}</li>
                            ))}
                        </ul>
                        <div className={kit.actions}>
                            <Button type="button" onClick={() => void reclassify(false)}>
                                Confirmar reclassificação
                            </Button>
                        </div>
                    </div>
                )}
            </fieldset>
            <p className={kit.feedback} role="status">
                {submit.error}
            </p>
            <FormFeedback message={submit.success} />
        </section>
    );
}
