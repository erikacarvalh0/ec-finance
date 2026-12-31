'use client';

import { useState, type ReactNode } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { ExpenseActions, type ExpenseAction } from '@/components/ExpenseActions';
import { ExpenseDetails } from '@/components/ExpenseDetails';
import { ExpenseDelete } from '@/components/ExpenseDelete';
import { ExpenseInstallments } from '@/components/ExpenseInstallments';
import type { InstallmentOccurrence } from '@/components/ExpenseInstallments/utils';
import { ExpensePayment } from '@/components/ExpensePayment';
import { ExpenseSkipMonth } from '@/components/ExpenseSkipMonth';
import { ExpenseArchiveButton } from '@/components/finance/expense-archive-button';
import { ExpenseForm } from '@/components/ExpenseForm';
import type { ExpenseTableRow } from '@/components/ExpenseTable';
import { formatMonth } from '@/lib/format';

type RecordData = {
    id: string;
    description: string;
    amountInCents: string;
    type: 'FIXED' | 'VARIABLE';
    paymentMethod: string;
    date: string;
    firstDueDate: string;
    installments: number;
    endsOn: string;
    categoryId: string;
    cardId?: string;
    imported?: boolean;
    /** Repeats every month: the month an edit applies from. */
    from?: { month: string; chargeMonth: string };
    /** Charges in several months: the month archiving applies from. */
    archiveFrom?: { month: string; chargeMonth: string };
    /** First month it counts, when archiving or editing split it (YYYY-MM-DD). */
    startsOn?: string;
};

export function ExpenseRowActions({
    row,
    expense,
    archived,
    settleable = true,
    categories,
    cards = [],
    occurrences,
    additionalActions,
}: {
    row: Omit<ExpenseTableRow, 'actions'> & { month: string; state: string };
    expense: RecordData;
    archived: boolean;
    /** False for a card purchase, which is paid with its invoice. */
    settleable?: boolean;
    cards?: Array<{ id: string; name: string }>;
    categories: Array<{ id: string; name: string }>;
    occurrences: InstallmentOccurrence[];
    additionalActions?: ReactNode;
}) {
    const [action, setAction] = useState<ExpenseAction | null>(null);
    function closeDialog() {
        setAction(null);
    }
    // Repeats every month and is paid on its own: one month can be left out.
    const skippable = settleable && expense.type === 'FIXED' && expense.installments === 1 && !expense.imported;
    // An automatic debit is paid on its own once due: that does not mean it was charged.
    const removable =
        row.state === 'PENDING' || (row.state === 'SETTLED' && expense.paymentMethod === 'AUTOMATIC_DEBIT');
    const handlers: Partial<Record<ExpenseAction, () => void>> = {
        details: () => setAction('details'),
        installments: () => setAction('installments'),
        ...(archived
            ? { restore: () => setAction('restore'), delete: () => setAction('delete') }
            : {
                  edit: () => setAction('edit'),
                  archive: () => setAction('archive'),
                  ...(settleable && row.state === 'PENDING' ? { pay: () => setAction('pay') } : {}),
                  ...(settleable && row.state === 'SETTLED' ? { reopen: () => setAction('reopen') } : {}),
                  ...(skippable && removable ? { skipMonth: () => setAction('skipMonth') } : {}),
                  ...(skippable && row.state === 'CANCELED' ? { unskipMonth: () => setAction('unskipMonth') } : {}),
              }),
    };
    return (
        <>
            <ExpenseActions
                description={expense.description}
                archived={archived}
                paid={row.state === 'SETTLED'}
                installments={expense.installments}
                handlers={handlers}
            />
            {action && (
                <AppDialog
                    size="lg"
                    onClose={closeDialog}
                    icon={
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <path d="M8 12h8" />
                        </svg>
                    }
                    title={
                        action === 'details'
                            ? 'Detalhes da despesa'
                            : action === 'edit'
                              ? 'Editar despesa'
                              : action === 'pay' || action === 'reopen'
                                ? `Marcar ${expense.description} de ${row.amount} como ${action === 'pay' ? 'paga' : 'pendente'}?`
                                : action === 'skipMonth'
                                  ? `Remover ${expense.description} de ${formatMonth(row.month)}?`
                                  : action === 'unskipMonth'
                                    ? `Restaurar ${expense.description} em ${formatMonth(row.month)}?`
                                    : action === 'archive'
                                      ? expense.archiveFrom
                                          ? `Arquivar ${expense.description} de ${formatMonth(expense.archiveFrom.month)} em diante?`
                                          : `Deseja arquivar ${expense.description}?`
                                      : expense.description
                    }
                >
                    {action === 'details' && (
                        <>
                            <ExpenseDetails
                                expense={{ ...row, type: expense.type === 'FIXED' ? 'Fixa' : 'Variável' }}
                                footer={
                                    <ExpenseArchiveButton
                                        id={expense.id}
                                        archived={archived}
                                        from={expense.archiveFrom}
                                        onSuccess={closeDialog}
                                        leading={additionalActions}
                                    />
                                }
                            />
                        </>
                    )}
                    {action === 'delete' && archived && (
                        <ExpenseDelete id={expense.id} description={expense.description} onClose={closeDialog} />
                    )}
                    {action === 'edit' && (
                        <ExpenseForm record={expense} categories={categories} cards={cards} onSuccess={closeDialog} />
                    )}
                    {action === 'pay' && (
                        <p>
                            Após marcar essa despesa como paga, ela sairá da lista de pendências. Você poderá alterar o
                            pagamento posteriormente.
                        </p>
                    )}
                    {action === 'reopen' && (
                        <p>
                            Após marcar essa despesa como pendente, ela sairá da lista de despesas pagas. Você poderá
                            alterar a pendência posteriormente.
                        </p>
                    )}
                    {(action === 'pay' || action === 'reopen') && (
                        <ExpensePayment
                            id={expense.id}
                            month={row.month}
                            paid={row.state === 'SETTLED'}
                            direct
                            onSuccess={closeDialog}
                        />
                    )}
                    {(action === 'skipMonth' || action === 'unskipMonth') && (
                        <ExpenseSkipMonth
                            id={expense.id}
                            month={row.month}
                            skipped={action === 'unskipMonth'}
                            onSuccess={closeDialog}
                        />
                    )}
                    {action === 'installments' && <ExpenseInstallments expense={expense} occurrences={occurrences} />}
                    {(action === 'archive' || action === 'restore') && (
                        <ExpenseArchiveButton
                            id={expense.id}
                            archived={archived}
                            from={expense.archiveFrom}
                            direct={action === 'archive'}
                            onSuccess={closeDialog}
                        />
                    )}
                </AppDialog>
            )}
        </>
    );
}
