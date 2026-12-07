/** Preset category colors. The first five are the defaults new users get. */
export const CATEGORY_COLORS = [
    { value: '#16C6A2', label: 'Verde-água' },
    { value: '#12BCE5', label: 'Azul-claro' },
    { value: '#9B68E8', label: 'Roxo' },
    { value: '#F45AA7', label: 'Rosa' },
    { value: '#929BAA', label: 'Cinza' },
    { value: '#43A047', label: 'Verde' },
    { value: '#12786F', label: 'Verde-petróleo' },
    { value: '#3E7BFA', label: 'Azul' },
    { value: '#EF5350', label: 'Vermelho' },
    { value: '#FF7043', label: 'Laranja' },
    { value: '#F5A623', label: 'Âmbar' },
    { value: '#8D6E63', label: 'Marrom' },
] as const;

/** Share of the category color in the icon background; the rest is white. Matches the default pairs. */
const TINT = 0.18;

/** Light background for the category icon, derived from its color (e.g. #16C6A2 → #D5F6EF). */
export function iconBackgroundFor(color: string): string {
    const match = /^#([0-9a-f]{6})$/i.exec(color);
    if (!match) throw new Error('Cor inválida: ' + color);
    const channels = [0, 2, 4].map((i) => parseInt(match[1].slice(i, i + 2), 16));
    return (
        '#' +
        channels
            .map((c) =>
                Math.round(c * TINT + 255 * (1 - TINT))
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
            .toUpperCase()
    );
}
