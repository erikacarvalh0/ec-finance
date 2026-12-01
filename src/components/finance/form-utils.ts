'use client';

import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

/** Reais typed by the user → cents string, with the forms' validation message. */
export function toCents(value: string): string {
    return reaisInputToCents(value, {
        invalid: 'Informe um valor válido, com até duas casas decimais.',
    });
}

export async function submitJson(url: string, body: unknown) {
    await sendJson(url, { body, errorMessage: 'Não foi possível salvar os dados.' });
}

/**
 * Save + feedback state for the expense/income dialogs, built on
 * `useSubmitAction`: one fixed success message per form.
 */
export function useFeedback(successMessage = 'Salvo com sucesso.') {
    const submit = useSubmitAction();

    function save(action: () => Promise<void>, options?: { refresh?: boolean | 'action' }) {
        return submit.run(async () => {
            await action();
            return successMessage;
        }, options);
    }

    return {
        message: submit.error || submit.success,
        error: submit.error,
        success: submit.success,
        clear: submit.clear,
        saving: submit.pending,
        save,
    };
}
