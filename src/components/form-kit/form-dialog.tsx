'use client';

import { useRef, useState, type ComponentProps, type RefObject } from 'react';
import { Form } from '@erikacarvalho/design-system/Form';
import { AppDialog } from '@/components/app-dialog';
import { errorText } from '@/lib/error-text';
import kit from './fields.module.css';

type Submit = NonNullable<ComponentProps<typeof Form>['handleSubmit']>;
export type FormValues = Parameters<Submit>[0];
type Values = FormValues;

/** A submitted field as trimmed text. */
export const fieldText = (values: FormValues, key: string) => String(values[key] ?? '').trim();

/**
 * The shell the app's form dialogs share: the ECDS Form with the app's field
 * kit, disabled while saving, a form-wide error line, and the discard guard.
 */
export function FormDialog({
    title,
    intro,
    submitLabel,
    columns = 'two',
    onClose,
    onSubmit,
    returnFocusTo,
    children,
}: {
    title: string;
    intro?: string;
    submitLabel: string;
    columns?: 'one' | 'two';
    onClose: () => void;
    /** Resolves when saved; throws an Error whose message is shown under the form. */
    onSubmit: (values: Values) => Promise<void>;
    returnFocusTo?: RefObject<HTMLElement | null>;
    children: ComponentProps<typeof Form>['children'];
}) {
    const dirty = useRef(false);
    const saving = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const save: Submit = async (values) => {
        if (saving.current) return;
        saving.current = true;
        setBusy(true);
        setError('');
        try {
            await onSubmit(values);
            dirty.current = false;
            onClose();
        } catch (failure) {
            setError(errorText(failure, 'Não foi possível salvar.'));
        } finally {
            saving.current = false;
            setBusy(false);
        }
    };

    return (
        <AppDialog
            title={title}
            onClose={onClose}
            busy={busy}
            isDirty={() => dirty.current}
            returnFocusTo={returnFocusTo}
        >
            {intro && <p className={kit.intro}>{intro}</p>}
            <fieldset
                className={kit.plain}
                disabled={busy}
                onChange={() => {
                    dirty.current = true;
                    setError('');
                }}
            >
                <Form
                    customClass={[kit.fields, kit[columns]].join(' ')}
                    handleSubmit={save}
                    buttonText={busy ? 'Salvando…' : submitLabel}
                >
                    {children}
                </Form>
            </fieldset>
            <p className={kit.feedback} role="alert">
                {error}
            </p>
        </AppDialog>
    );
}
