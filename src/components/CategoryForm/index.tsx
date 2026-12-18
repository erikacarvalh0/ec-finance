'use client';
import { useState } from 'react';
import { Input } from '@erikacarvalho/design-system/Input';
import { Form } from '@erikacarvalho/design-system/Form';
import { Select } from '@erikacarvalho/design-system/Select';
import { CATEGORY_COLORS, iconBackgroundFor } from '@/modules/categories/colors';
import type { ManagedCategory } from '@/modules/categories/management';
import { CATEGORY_SYMBOLS } from '@/components/CategoryTable/symbols';
import styles from './index.module.css';

const icons = Object.keys(CATEGORY_SYMBOLS);
const DEFAULT_COLOR = '#929BAA';

export function CategoryForm({
    row,
    busy,
    save,
}: {
    row?: ManagedCategory;
    busy: boolean;
    save: (category: unknown) => void;
}) {
    const [color, setColor] = useState((row?.color ?? DEFAULT_COLOR).toUpperCase());
    const [icon, setIcon] = useState(row?.icon ?? 'ellipsis');
    const preset = CATEGORY_COLORS.find((c) => c.value === color);
    return (
        <fieldset disabled={busy} className={styles['category-form']}>
            <Form
                buttonText="Salvar categoria"
                handleSubmit={(values) => save({ name: values.categoryName, color: values.color, icon: values.icon })}
            >
                {/* Not "name": the DS derives the input id from it plus a 0–9 random suffix,
                    and the profile form on the same page has a "name" field too. */}
                <Input
                    name="categoryName"
                    label="Nome"
                    defaultValue={row?.name ?? ''}
                    isRequired
                    validate={(value) =>
                        value.trim().length >= 1 && value.trim().length <= 100
                            ? undefined
                            : 'Informe de 1 a 100 caracteres.'
                    }
                />
                <div role="radiogroup" aria-label="Cor" className={styles['category-form__colors']}>
                    <span className={styles['category-form__label']} aria-hidden="true">
                        Cor
                    </span>
                    <div className={styles['category-form__swatches']}>
                        {CATEGORY_COLORS.map((c) => (
                            <button
                                key={c.value}
                                type="button"
                                role="radio"
                                aria-checked={color === c.value}
                                aria-label={c.label}
                                title={c.label}
                                className={styles['category-form__swatch']}
                                style={{ backgroundColor: c.value }}
                                onClick={() => setColor(c.value)}
                            />
                        ))}
                        <label className={styles['category-form__custom']} title="Outra cor">
                            <input
                                type="color"
                                aria-label="Outra cor"
                                value={color.toLowerCase()}
                                onChange={(e) => setColor(e.target.value.toUpperCase())}
                            />
                        </label>
                    </div>
                    <input type="hidden" name="color" value={color} />
                </div>
                <Select name="icon" label="Ícone" options={icons} value={icon} onValueChange={setIcon} isRequired />
                <p className={styles['category-form__preview']} aria-live="polite">
                    <span
                        aria-hidden="true"
                        className={styles['category-form__symbol']}
                        style={{ backgroundColor: iconBackgroundFor(color), color }}
                    >
                        {CATEGORY_SYMBOLS[icon] ?? '…'}
                    </span>
                    Cor: {preset?.label ?? color}
                </p>
            </Form>
        </fieldset>
    );
}
