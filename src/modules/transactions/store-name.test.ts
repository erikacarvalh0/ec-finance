import { describe, expect, it } from 'vitest';
import { cleanStoreName } from './store-name';

describe('cleanStoreName', () => {
    it.each([
        ['PG *LOJA TESTE', 'LOJA TESTE'],
        ['Mp *Padaria', 'Padaria'],
        ['MERCADOPAGO*LIVRARIA - Parcela 2/3', 'LIVRARIA - Parcela 2/3'],
        ['EBANX * CURSO', 'CURSO'],
        ['Estorno de "PG *Loja"', 'Estorno de "Loja"'],
        ['IFD*PIZZARIA TESTE', 'iFood - PIZZARIA TESTE'],
    ])('%s → %s', (printed, store) => expect(cleanStoreName(printed)).toBe(store));

    it.each(['PADARIA & CIA*Loja', 'MERCADO PAGO', 'PG *1234', 'MP3 STORE', 'PAG BOLETO BANCARIO'])(
        'keeps %s',
        (printed) => expect(cleanStoreName(printed)).toBe(printed),
    );
});
