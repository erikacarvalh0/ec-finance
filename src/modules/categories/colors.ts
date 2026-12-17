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

function luminance(hex: string) {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

const hex = (channels: number[]) =>
    '#' +
    channels
        .map((c) => Math.round(c).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();

/**
 * Colors of a category tag: its icon background behind, and its color darkened
 * until the text reaches WCAG AA contrast (4.5:1) on that background.
 */
export function categoryBadgeColors(color: string): { background: string; text: string } {
    const background = iconBackgroundFor(color);
    const channels = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    let text = hex(channels);
    for (let shade = 1; contrast(text, background) < 4.5 && shade > 0; shade -= 0.05) {
        text = hex(channels.map((c) => c * shade));
    }
    return { background, text };
}
