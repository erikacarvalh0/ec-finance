import { describe, expect, it } from 'vitest';
import { categorizer, knownGroup } from './categorize';

const categories = [
    { id: 'food', name: 'Alimentação', color: '#16C6A2' },
    { id: 'home', name: 'Casa', color: '#12BCE5' },
    { id: 'gifts', name: 'Presentes', color: '#929BAA' },
];
const group = (description: string, file?: string) => knownGroup(description, file)?.name ?? null;

describe('knownGroup', () => {
    it.each([
        ['Ifd*Restaurante do Zé', 'Alimentação'],
        ['Uber Eats', 'Alimentação'],
        ['Uber* Trip', 'Transporte'],
        ['Supermercado Bom Preço', 'Alimentação'],
        ['Mercadolivre*Loja', 'Compras'],
        ['Mercado Livre', 'Compras'],
        ['Netflix.Com', 'Streaming'],
        ['Amazonprimebr', 'Streaming'],
        ['Amazon Marketplace', 'Compras'],
        ['Drogaria São Paulo', 'Saúde'],
        ['Posto Shell', 'Transporte'],
        ['Cinemark', 'Lazer'],
        ['Tok Stok - Parcela 3/10', 'Moradia'],
    ])('%s → %s', (description, name) => expect(group(description)).toBe(name));

    it('does not guess from part of a word', () => {
        expect(group('Barbearia Central')).toBeNull();
        expect(group('Zxy Comercio')).toBeNull();
    });

    it("prefers the file's own category", () => {
        expect(group('Zxy Comercio', 'restaurante')).toBe('Alimentação');
        expect(group('Uber', 'serviços')).toBe('Transporte');
    });
});

describe('categorizer', () => {
    it("uses the user's category, or an equivalent one, before suggesting a new one", () => {
        const suggest = categorizer({ categories, history: [] });
        expect(suggest({ description: 'Padaria Real' })).toMatchObject({ id: 'food' });
        expect(suggest({ description: 'Condominio Sol' })).toMatchObject({ id: 'home', name: 'Casa' });
        expect(suggest({ description: 'Spotify' })).toMatchObject({ id: null, name: 'Streaming' });
        expect(suggest({ description: 'Zxy' })).toBeNull();
    });

    it("follows the user's most recent choice for the store, other installments and refunds too", () => {
        const suggest = categorizer({
            categories,
            history: [
                { description: 'Padaria Real - Parcela 1/3', categoryId: 'gifts' },
                { description: 'Padaria Real', categoryId: 'food' },
            ],
        });
        for (const description of ['PADARIA REAL', 'Padaria Real - Parcela 2/3', 'Estorno de "Padaria Real"'])
            expect(suggest({ description, category: 'restaurante' })).toMatchObject({ id: 'gifts' });
    });
});

describe('payment processors', () => {
    it('learns from a purchase imported with the processor in its name', () => {
        const suggest = categorizer({
            categories: [{ id: 'c1', name: 'Casa nova', color: '#000000' }],
            history: [{ description: 'PG *LOJA TESTE', categoryId: 'c1' }],
        });
        expect(suggest({ description: 'LOJA TESTE' })?.id).toBe('c1');
        expect(suggest({ description: 'iFood - PIZZA TESTE' })?.name).toBe('Alimentação');
    });
});
