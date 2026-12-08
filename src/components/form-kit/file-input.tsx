'use client';

import { useState } from 'react';
import styles from './file-input.module.css';

/**
 * File field with the app's field look: the label, an outlined "Escolher
 * arquivo" button and the chosen file name. The native control (whose button
 * text follows the browser language) stays in the page, visually hidden.
 */
export function FileInput({
    label,
    accept,
    disabled,
    onFile,
}: {
    label: string;
    accept?: string;
    disabled?: boolean;
    onFile: (file: File | undefined) => void;
}) {
    const [name, setName] = useState('');

    return (
        <label className={styles.file} data-disabled={disabled || undefined}>
            <span className={styles.label}>{label}</span>
            <span className={styles.row}>
                <input
                    className="visually-hidden"
                    type="file"
                    aria-label={label}
                    accept={accept}
                    disabled={disabled}
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        setName(file?.name ?? '');
                        onFile(file);
                    }}
                />
                <span className={styles.button} aria-hidden="true">
                    Escolher arquivo
                </span>
                <span className={styles.name}>{name || 'Nenhum arquivo escolhido'}</span>
            </span>
        </label>
    );
}
