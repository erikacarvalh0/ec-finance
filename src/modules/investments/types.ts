/** Investment types with the color each has in "Distribuição da carteira" and in the portfolio table's tags. */
export const INVESTMENT_TYPES = [
    { name: 'Renda Fixa', color: '#00777A' },
    { name: 'Tesouro Direto', color: '#58C9D4' },
    { name: 'Renda Variável', color: '#FF6584' },
    { name: 'Outros', color: '#F5A623' },
] as const;

/** Slices without a color of their own (institutions), largest first; the last is for the rest. */
const SERIES_COLORS = [...INVESTMENT_TYPES.map(({ color }) => color), '#9B68E8', '#929BAA'];
const NEUTRAL = '#929BAA';

/** The color of a type; undefined when it has none (not informed). */
export const investmentTypeColor = (name: string | null) => INVESTMENT_TYPES.find((type) => type.name === name)?.color;

/** The color of a chart slice: a type keeps its own, an institution takes the one of its position. */
export function distributionColor(group: 'types' | 'institutions', name: string, index: number): string {
    if (group === 'types') return investmentTypeColor(name) ?? NEUTRAL;
    return SERIES_COLORS[index] ?? NEUTRAL;
}
