'use client';

import { RowActions } from '@/components/row-actions';

export type ExpenseAction =
    | 'details'
    | 'edit'
    | 'pay'
    | 'reopen'
    | 'skipMonth'
    | 'unskipMonth'
    | 'settle'
    | 'installments'
    | 'archive'
    | 'restore'
    | 'delete';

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
                      ['settle', 'Editar recebimento'],
                      ['edit', 'Editar entrada'],
                      ['archive', 'Arquivar entrada'],
                  ]
            : [
                  ['details', 'Ver detalhes'],
                  ...(!archived
                      ? ([
                            ['edit', 'Editar despesa'],
                            paid ? ['reopen', 'Marcar como pendente'] : ['pay', 'Marcar como paga'],
                            ['skipMonth', 'Remover deste mês'],
                            ['unskipMonth', 'Restaurar neste mês'],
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
