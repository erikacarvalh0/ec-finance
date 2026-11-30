// Plain module (no 'use client') so server pages and client controls share it.

export type OccurrenceKind = 'expense' | 'income';
export type OccurrenceStatus = 'PENDING' | 'SETTLED' | 'CANCELED';

export const OCCURRENCE_STATUSES: readonly OccurrenceStatus[] = ['PENDING', 'SETTLED', 'CANCELED'];

export function occurrenceStatusLabel(kind: OccurrenceKind, status: OccurrenceStatus): string {
    if (status === 'SETTLED') return kind === 'expense' ? 'Pago' : 'Recebido';
    return status === 'CANCELED' ? 'Cancelado' : 'Pendente';
}
