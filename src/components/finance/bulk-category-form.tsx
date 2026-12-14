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

// The "Nova categoria" field starts empty: "Alterar" stays off until a category (or "Sem categoria") is chosen.
const NOT_CHOSEN = '';
const UNCATEGORIZED = 'none';

export function BulkCategoryForm({ rows, categories }: { rows: Row[]; categories: Category[] }) {
    const [ids, setIds] = useState<string[]>([]);
    const [choice, setChoice] = useState(NOT_CHOSEN);
    const submit = useSubmitAction();

    function reclassify() {
        return submit.run(async () => {
            await sendJson('/api/expenses/bulk-category', {
                body: { ids, categoryId: choice === UNCATEGORIZED ? null : choice, preview: false },
                errorMessage: 'Não foi possível reclassificar as despesas.',
                preferApiError: false,
            });
            const count = ids.length;
            setIds([]);
            setChoice(NOT_CHOSEN);
            return count === 1 ? '1 despesa atualizada.' : `${count} despesas atualizadas.`;
        });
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
                                    onChange={(event) => setIds(event.target.checked ? rows.map((row) => row.id) : [])}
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
                                        onChange={(event) =>
                                            setIds((old) =>
                                                event.target.checked
                                                    ? [...old, row.id]
                                                    : old.filter((id) => id !== row.id),
                                            )
                                        }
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
                        options={[
                            { value: NOT_CHOSEN, label: 'Escolha a categoria' },
                            { value: UNCATEGORIZED, label: NO_CATEGORY_OPTION.label },
                            ...categoryOptions(categories),
                        ]}
                        value={choice}
                        onValueChange={setChoice}
                        disabled={submit.pending}
                    />
                    <div className={kit.actions}>
                        <Button
                            type="button"
                            disabled={!ids.length || choice === NOT_CHOSEN || submit.pending}
                            onClick={() => void reclassify()}
                        >
                            {ids.length > 1 ? `Alterar ${ids.length} despesas` : 'Alterar'}
                        </Button>
                    </div>
                </div>
            </fieldset>
            <p className={kit.feedback} role="status">
                {submit.error}
            </p>
            <FormFeedback message={submit.success} />
        </section>
    );
}
