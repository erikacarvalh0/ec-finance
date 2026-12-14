'use client';

import { RowActions } from '@/components/row-actions';

export type ExpenseAction =
    'details' | 'edit' | 'pay' | 'reopen' | 'settle' | 'installments' | 'archive' | 'restore' | 'delete' | 'end';

export function ExpenseActions({
    description,
    archived,
    paid,
    installments,
    handlers,
    entity = 'expense',
}: {
    entity?: 'expense' | 'income';
    description: string;
    archived: boolean;
    paid: boolean;
    installments: number;
    handlers: Partial<Record<ExpenseAction, () => void>>;
}) {
    const actions: Array<[ExpenseAction, string]> =
        entity === 'income'
            ? archived
                ? [['restore', 'Restaurar entrada']]
                : [
                      ['settle', 'Registrar recebimento'],
                      ['edit', 'Editar entrada'],
                      ['end', 'Encerrar recorrência'],
                      ['archive', 'Arquivar entrada'],
                  ]
            : [
                  ['details', 'Ver detalhes'],
                  ...(!archived
                      ? ([
                            ['edit', 'Editar despesa'],
                            paid ? ['reopen', 'Marcar como pendente'] : ['pay', 'Marcar como paga'],
                        ] as Array<[ExpenseAction, string]>)
                      : []),
                  ...(installments > 1
                      ? ([['installments', 'Visualizar parcelas']] as Array<[ExpenseAction, string]>)
                      : []),
                  ...((archived
                      ? [
                            ['restore', 'Restaurar despesa'],
                            ['delete', 'Excluir permanentemente'],
                        ]
                      : [['archive', 'Arquivar despesa']]) as Array<[ExpenseAction, string]>),
              ];

    return (
        <RowActions
            label={`Ações de ${description}`}
            items={actions
                .filter(([action]) => handlers[action])
                .map(([action, label]) => ({ label, onSelect: () => handlers[action]?.() }))}
        />
    );
}
