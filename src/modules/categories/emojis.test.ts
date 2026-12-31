import { expect, it } from 'vitest';
import { CATEGORY_EMOJIS, categoryEmoji, searchCategoryEmojis } from './emojis';

const found = (query: string) => searchCategoryEmojis(query).map(([emoji]) => emoji);

it('lists each emoji and each name once', () => {
    expect(new Set(CATEGORY_EMOJIS.map(([emoji]) => emoji)).size).toBe(CATEGORY_EMOJIS.length);
    expect(new Set(CATEGORY_EMOJIS.map(([, label]) => label)).size).toBe(CATEGORY_EMOJIS.length);
});

it('finds emojis by their name or other words, ignoring accents and case', () => {
    expect(found('casa')).toContain('🏠');
    expect(found('VIAGEM')).toContain('✈️');
    expect(found('roupa')).toContain('👗');
    expect(found('onibus')).toEqual(['🚌']);
    expect(found('carro gas')).toEqual(['⛽']);
    expect(found('xyz')).toEqual([]);
    expect(found(' ')).toHaveLength(CATEGORY_EMOJIS.length);
});

it('shows the default emoji for an old icon name or none', () => {
    expect(categoryEmoji('🐾')).toBe('🐾');
    expect(categoryEmoji('ellipsis')).toBe('🏷️');
    expect(categoryEmoji(undefined)).toBe('🏷️');
});
