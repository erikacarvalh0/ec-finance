const compact = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    // Both, or the server and the browser differ ("3,70" and "3,7").
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
});

/** "R$ 8,25 mi": an axis value where the full amount has no room. */
export const compactCurrency = (cents: number) => compact.format(cents / 100);
