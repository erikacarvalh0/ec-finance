'use client';

import { Button } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

/** Archives an active expense/income, or restores an archived one. */
export function ArchiveButton({
    kind,
    id,
    archived,
}: {
    kind: 'expense' | 'income';
    id: string;
    archived: boolean;
}) {
    const submit = useSubmitAction();
    const resource = kind === 'expense' ? 'expenses' : 'incomes';

    function toggle() {
        return submit.run(async () => {
            await sendJson(`/api/${resource}/${encodeURIComponent(id)}/archive`, {
                method: 'PATCH',
                body: { archived: !archived },
                errorMessage: 'Não foi possível atualizar o arquivo.',
            });
        });
    }

    return (
        <div>
            <Button type="button" size="sm" disabled={submit.pending} onClick={toggle}>
                {archived ? 'Restaurar' : 'Arquivar'}
            </Button>
            <span role="status">{submit.message}</span>
        </div>
    );
}
