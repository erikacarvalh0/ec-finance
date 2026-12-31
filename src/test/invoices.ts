import { buildTextPdf } from './pdf';

/**
 * Invented invoices laid out like the ones of each bank, for the readers' tests
 * (never real statements). Every one is of September 2026: due on 10/10, with
 * the same kinds of line, so one expectation fits them all.
 */
type Cell = [x: number, text: string];
type Row = Cell[];

/** Rows from the top of each page down; a cell is one piece of text. */
const pdf = (...pages: Row[][]) => {
    const items = pages.flatMap((rows, page) =>
        rows.flatMap((cells, row) => cells.map(([x, text]) => ({ page: page + 1, x, y: 790 - row * 14, text }))),
    );
    return (password?: string) => buildTextPdf(items, password);
};
/** Right-aligned, as amounts are printed. */
const end = (right: number, text: string): Cell => [
    // Helvetica at 9 points: digits are 5 wide; separators, spaces and minus signs about half.
    right - [...text].reduce((sum, char) => sum + (/[.,\s]/.test(char) ? 2.5 : char === '-' ? 3 : 5), 0),
    text,
];

/** Two lists side by side, dates without a year, the installment stuck to the store, next invoices at the end. */
const itau = pdf(
    [
        [[50, 'Banco Itaú S.A.']],
        [[50, 'Vencimento: 10/10/2026'], [300, 'Total desta fatura'], end(520, '1.205,40')],
        [[50, 'Emissão: 03/10/2026']],
        [[50, 'Total da fatura anterior'], end(300, '500,00')],
    ],
    [
        [
            [125, 'Pagamentos efetuados'],
            [355, 'Lançamentos: compras e saques'],
        ],
        [
            [125, '10/09'],
            [155, 'PAGAMENTO EFETUADO'],
            end(335, '-500,00'),
            [355, '20/09'],
            [385, 'POSTO TESTE'],
            end(565, '150,00'),
        ],
        [
            [125, 'Lançamentos: compras e saques'],
            [385, 'TRANSPORTE .CURITIBA'],
        ],
        [[125, 'DATA'], [155, 'ESTABELECIMENTO'], [355, '21/09'], [385, 'ESTORNO LOJA TESTE'], end(565, '-30,00')],
        [[125, '05/09'], [155, 'MERCADO TESTE'], end(335, '1.000,10'), [355, 'Lançamentos internacionais']],
        [[155, 'ALIMENTACAO .SAO PAULO'], [355, '22/09'], [385, 'SITE EXTERIOR'], end(565, '25,00')],
        [[125, '12/07'], [155, 'MOVEIS TESTE03/10'], end(335, '59,30'), [385, '4,66 USD 5,36']],
        [[155, 'CASA .SAO PAULO'], [355, 'Repasse de IOF em R$'], end(565, '1,00')],
        [
            [125, 'Lançamentos no cartão (final 1111)'],
            end(335, '1.059,40'),
            [355, 'Compras parceladas - próximas faturas'],
        ],
        [[355, '12/07'], [385, 'MOVEIS TESTE04/10'], end(565, '59,30')],
    ],
);

/** Whole rows in one piece of text, a marker before the date, the installment in its own column, dollars at the end. */
const santander = pdf([
    [
        [40, 'Santander'],
        [300, 'Total a Pagar'],
        [420, 'Vencimento'],
    ],
    [
        [300, 'R$ 1.205,40'],
        [420, '10/10/2026'],
    ],
    [[40, 'Detalhamento da Fatura']],
    [[40, 'PESSOA TESTE - 1111 XXXX XXXX 1111']],
    [[40, 'Pagamento e Demais Créditos']],
    [[48, '10/09'], [80, 'PAGAMENTO DE FATURA'], end(270, '-500,00')],
    [[48, '21/09'], [80, 'ESTORNO LOJA TESTE'], end(270, '-30,00')],
    [
        [40, 'Parcelamentos'],
        [320, 'Despesas'],
    ],
    [
        [40, '3'],
        [48, '12/07'],
        [80, 'MOVEIS TESTE'],
        [215, '03/10'],
        end(270, '59,30'),
        [312, '2'],
        [320, '20/09'],
        [352, 'POSTO TESTE'],
        end(542, '150,00'),
    ],
    [[40, 'Despesas'], [320, '22/09'], [352, 'SITE EXTERIOR'], end(542, '25,00'), end(580, '4,66')],
    [[48, '05/09'], [80, 'MERCADO TESTE'], end(270, '1.000,10'), [352, 'COTAÇÃO DOLAR R$ 5,3676']],
    [[40, 'VALOR TOTAL'], end(270, '1.059,40'), [352, 'IOF DESPESA NO EXTERIOR'], end(542, '1,00')],
]);

/** One list with the city, dollars and exchange rate before the amount, a panel beside it, credits ending in "-". */
const bradesco = pdf(
    [
        [[40, 'Banco Bradesco S/A']],
        [
            [40, 'Total da Fatura'],
            [200, 'Vencimento'],
        ],
        [
            [40, 'R$ 1.205,40'],
            [200, '10/10/2026'],
        ],
    ],
    [
        [
            [40, 'Histórico de Lançamentos'],
            [400, 'Limites'],
        ],
        [
            [40, 'Data'],
            [70, 'Histórico'],
            [190, 'Cidade'],
            [250, 'US$'],
            [280, 'Cotação'],
            [330, 'R$'],
            [400, 'Total'],
            end(540, '9.000,00'),
        ],
        [[40, '10/09'], [70, 'PAG BOLETO BANCARIO'], end(345, '500,00'), [347, '-']],
        [[40, '05/09'], [70, 'MERCADO TESTE'], [190, 'SAO PAULO'], end(345, '1.000,10')],
        [
            [40, '12/07'],
            [70, 'MOVEIS TESTE03/10'],
            [190, 'SAO PAULO'],
            end(345, '59,30'),
            [400, 'Total para as próximas faturas'],
            end(560, '415,10'),
        ],
        [[40, '20/09'], [70, 'POSTO TESTE'], [190, 'CURITIBA'], end(345, '150,00'), [400, 'Saque'], end(540, '900,00')],
        [[40, '21/09'], [70, 'ESTORNO LOJA TESTE'], end(345, '30,00'), [347, '-']],
        [[40, '22/09'], [70, 'SITE EXTERIOR'], end(265, '4,66'), [280, '5,3676'], end(345, '25,00')],
        [[40, '22/09'], [70, 'IOF SITE EXTERIOR'], end(345, '1,00')],
    ],
);

/** Dates with the month by name and the year, "-" as a separator, "+" for credits. */
const inter = pdf(
    [
        [[40, 'Resumo da fatura']],
        [
            [40, 'Limite de crédito total'],
            [300, 'Total da sua fatura'],
        ],
        [
            [40, 'R$ 10.000,00'],
            [300, 'R$ 1.205,40'],
        ],
        [[40, 'Data de Vencimento']],
        [[40, '10/10/2026']],
    ],
    [
        [[40, 'Despesas da fatura']],
        [[40, 'CARTÃO 1111****1111']],
        [
            [40, 'Data'],
            [130, 'Movimentação'],
            [380, 'Beneficiário'],
            [480, 'Valor'],
        ],
        [
            [40, '10 de set. 2026'],
            [130, 'PAGAMENTO ON LINE'],
            [380, '-'],
            [480, '+ R$ 500,00'],
        ],
        [
            [40, '05 de set. 2026'],
            [130, 'MERCADO TESTE'],
            [380, '-'],
            [480, 'R$ 1.000,10'],
        ],
        [
            [40, '12 de jul. 2026'],
            [130, 'MOVEIS TESTE (Parcela 03 de 10)'],
            [380, '-'],
            [480, 'R$ 59,30'],
        ],
        [
            [40, '20 de set. 2026'],
            [130, 'POSTO TESTE'],
            [380, '-'],
            [480, 'R$ 150,00'],
        ],
        [
            [40, '21 de set. 2026'],
            [130, 'ESTORNO LOJA TESTE'],
            [380, '-'],
            [480, '+ R$ 30,00'],
        ],
        [
            [40, '22 de set. 2026'],
            [130, 'SITE EXTERIOR'],
            [380, '-'],
            [480, 'R$ 25,00'],
        ],
        [
            [40, '22 de set. 2026'],
            [130, 'IOF SITE EXTERIOR'],
            [380, '-'],
            [480, 'R$ 1,00'],
        ],
        [
            [40, 'Total CARTÃO 1111****1111'],
            [480, 'R$ 1.205,40'],
        ],
        [[40, 'Próxima fatura']],
        [
            [40, '12 de jul. 2026'],
            [130, 'MOVEIS TESTE (Parcela 04 de 10)'],
            [380, '-'],
            [480, 'R$ 59,30'],
        ],
    ],
);

/** Lowercase months, payments and refunds without a sign, dollars written in the description. */
const c6 = pdf([
    [
        [40, 'C6 Bank'],
        [200, 'Vencimento: 10/10/2026'],
    ],
    [
        [40, 'Valor da fatura: R$ 1.205,40'],
        [300, 'compras feitas até 03/10/26'],
    ],
    [[40, 'Transações do cartão principal']],
    [[40, '10 set'], [90, 'Inclusao de Pagamento'], end(540, '500,00')],
    [[40, '05 set'], [90, 'MERCADO TESTE'], end(540, '1.000,10')],
    [[40, '12 jul'], [90, 'MOVEIS TESTE - Parcela 3/10'], end(540, '59,30')],
    [[40, '20 set'], [90, 'POSTO TESTE'], end(540, '150,00')],
    [[40, '21 set'], [90, 'ESTORNO LOJA TESTE'], end(540, '30,00')],
    [[40, '22 set'], [90, 'SITE EXTERIOR'], [300, 'US USD 4,66 | Cotação R$ 5,36'], end(540, '25,00')],
    [[40, '22 set'], [90, 'IOF SITE EXTERIOR'], end(540, '1,00')],
]);

/** "80,00-" for credits and the balance of the previous invoice among the charges. */
const carrefour = pdf([
    [[40, 'Cartão Carrefour - Banco CSF S/A']],
    [
        [40, 'Vencimento'],
        [200, 'Total da fatura atual'],
    ],
    [
        [40, '10/10/2026'],
        [200, 'R$ 1.205,40'],
    ],
    [[40, 'Lançamentos no Brasil']],
    [
        [40, 'Data'],
        [90, 'Descrição'],
        [480, 'Valor R$'],
    ],
    [[40, '10/09'], [90, 'Saldo fatura anterior'], end(540, '500,00')],
    [[40, '10/09'], [90, 'PAGAMENTO RECEBIDO'], end(540, '500,00-')],
    [[40, '05/09'], [90, 'MERCADO TESTE'], end(540, '1.000,10')],
    [[40, '12/07'], [90, 'MOVEIS TESTE - 3/10'], end(540, '59,30')],
    [[40, '20/09'], [90, 'POSTO TESTE'], end(540, '150,00')],
    [[40, '21/09'], [90, 'ESTORNO LOJA TESTE'], end(540, '30,00-')],
    [[40, 'Lançamentos no exterior']],
    [[40, '22/09'], [90, 'SITE EXTERIOR'], end(540, '25,00')],
    [[40, '22/09'], [90, 'IOF SITE EXTERIOR'], end(540, '1,00')],
    [[40, 'Total de despesas parceladas a vencer'], end(540, '415,10')],
]);

/** "24 Set." dates, one group per card, and the total of the next invoice before the list. */
const neon = pdf(
    [
        [
            [40, 'Total a pagar'],
            [200, 'Vencimento'],
            [330, 'Total próxima fatura'],
        ],
        [
            [40, 'R$ 1.205,40'],
            [200, '10/10/2026'],
            [330, 'R$ 59,30'],
        ],
    ],
    [
        [[40, 'Transações']],
        [
            [40, 'Cartão físico'],
            [200, 'De 03 de Setembro à 03 de Outubro'],
        ],
        [
            [40, '10 Set.'],
            [100, 'Pagamento recebido'],
            [470, '- R$ 500,00'],
        ],
        [
            [40, '05 Set.'],
            [100, 'MERCADO TESTE'],
            [470, 'R$ 1.000,10'],
        ],
        [
            [40, '12 Jul.'],
            [100, 'MOVEIS TESTE 3/10'],
            [470, 'R$ 59,30'],
        ],
        [
            [40, '20 Set.'],
            [100, 'POSTO TESTE'],
            [470, 'R$ 150,00'],
        ],
        [
            [40, '21 Set.'],
            [100, 'ESTORNO LOJA TESTE'],
            [470, '- R$ 30,00'],
        ],
        [
            [40, '22 Set.'],
            [100, 'SITE EXTERIOR'],
            [470, 'R$ 25,00'],
        ],
        [
            [40, '22 Set.'],
            [100, 'IOF SITE EXTERIOR'],
            [470, 'R$ 1,00'],
        ],
    ],
);

/** "Parcela 03 de 10" in the middle of the line and the next charges after the total. */
const mercadoPago = pdf([
    [
        [40, 'Total a pagar'],
        [200, 'Vence em'],
        [330, 'Limite total'],
    ],
    [
        [40, 'R$ 1.205,40'],
        [200, '10/10/2026'],
        [330, 'R$ 10.000,00'],
    ],
    [[40, 'Movimentações na fatura']],
    [
        [40, '10/09'],
        [90, 'Pagamento da fatura anterior'],
        [470, 'R$ 500,00'],
    ],
    [[40, 'Cartão Visa [************1111]']],
    [
        [40, '05/09'],
        [90, 'MERCADO TESTE'],
        [470, 'R$ 1.000,10'],
    ],
    [
        [40, '12/07'],
        [90, 'MOVEIS TESTE'],
        [300, 'Parcela 03 de 10'],
        [470, 'R$ 59,30'],
    ],
    [
        [40, '20/09'],
        [90, 'POSTO TESTE'],
        [470, 'R$ 150,00'],
    ],
    [
        [40, '21/09'],
        [90, 'ESTORNO LOJA TESTE'],
        [470, 'R$ 30,00'],
    ],
    [
        [40, '22/09'],
        [90, 'SITE EXTERIOR'],
        [470, 'R$ 25,00'],
    ],
    [
        [40, '22/09'],
        [90, 'IOF SITE EXTERIOR'],
        [470, 'R$ 1,00'],
    ],
    [
        [40, 'Total'],
        [470, 'R$ 1.205,40'],
    ],
    [[40, 'Lançamentos futuros']],
    [
        [40, '12/07'],
        [90, 'MOVEIS TESTE'],
        [300, 'Parcela 04 de 10'],
        [470, 'R$ 59,30'],
    ],
]);

/** Two-digit years, reais and dollars on every line, the installment on the line below. */
const xp = pdf([
    [
        [40, 'Vencimento 10/10/2026'],
        [300, 'Total da fatura'],
        [420, 'R$ 1.205,40'],
    ],
    [
        [40, 'Data'],
        [100, 'Descrição'],
        [430, 'R$'],
        [500, 'US$'],
    ],
    [[40, '10/09/26'], [100, 'Pagamento recebido'], end(450, '-500,00'), end(520, '0,00')],
    [[40, '05/09/26'], [100, 'MERCADO TESTE'], end(450, '1.000,10'), end(520, '0,00')],
    [[40, '12/07/26'], [100, 'MOVEIS TESTE -'], end(450, '59,30'), end(520, '0,00')],
    [[100, 'Parcela 3/10']],
    [[40, '20/09/26'], [100, 'POSTO TESTE'], end(450, '150,00'), end(520, '0,00')],
    [[40, '21/09/26'], [100, 'ESTORNO LOJA TESTE'], end(450, '-30,00'), end(520, '0,00')],
    [[40, '22/09/26'], [100, 'SITE EXTERIOR'], end(450, '25,00'), end(520, '4,66')],
    [[40, '22/09/26'], [100, 'IOF SITE EXTERIOR'], end(450, '1,00'), end(520, '0,00')],
]);

/** The year cut to one digit, a summary beside the charges, one list per card and the total on the payment slip. */
const porto = pdf(
    [
        [
            [402, 'CARTÃO Nº'],
            [482, 'VENCIMENTO'],
        ],
        [
            [405, '1111 11** **** 1111'],
            [496, '10/10/2026'],
        ],
        [
            [401, 'PAGAMENTO MÍNIMO'],
            [481, 'PAGAMENTO TOTAL'],
        ],
        [end(446, '180,81'), end(528, '1.205,40')],
        [
            [32, 'Saldo da fatura anterior'],
            end(285, '500,00'),
            [293, 'Dia/Mês'],
            [383, 'Descrição'],
            [503, 'US$'],
            [553, 'R$'],
        ],
        [[32, 'Pagamentos/Créditos (-)'], end(285, '530,00'), [293, 'DESPESAS NO BRASIL']],
        [[32, 'Despesas/Debitos (+)'], end(285, '1.235,40'), [293, 'PESSOA TESTE - NR.1111: R$ 1.029,40']],
        [[32, 'Saldo'], end(285, '1.205,40'), [293, '12/07/2'], [328, 'MOVEIS TESTE 03/10'], end(565, '59,30')],
        [[293, '10/09/2'], [328, 'PAGAMENTO'], end(565, '-500,00')],
        [[293, '05/09/2'], [328, 'MERCADO TESTE'], end(565, '1.000,10')],
        [[293, '21/09/2'], [328, 'ESTORNO LOJA TESTE'], end(565, '-30,00')],
        [[293, 'PESSOA TESTE - NR.2222: R$ 176,00']],
        [[293, '20/09/2'], [328, 'POSTO TESTE     SAO PAULO'], end(565, '150,00')],
        [[293, '22/09/2'], [328, 'SITE EXTERIOR'], end(565, '25,00')],
        [[293, '22/09/2'], [328, 'IOF SITE EXTERIOR'], end(565, '1,00')],
        [[293, 'DESPESAS NO EXTERIOR']],
        [[293, 'Total Nacional'], end(565, '1.205,40')],
    ],
    [
        [
            [32, 'Total desta fatura:'],
            [155, 'R$ 1.205,40'],
        ],
        [
            [35, 'Data do documento'],
            [440, 'Data de Vencimento'],
        ],
        [
            [35, '10/10/2026'],
            [440, '10/10/2026'],
        ],
    ],
);

export const PDF_INVOICES = {
    Itaú: itau,
    Santander: santander,
    Bradesco: bradesco,
    Inter: inter,
    C6: c6,
    Carrefour: carrefour,
    Neon: neon,
    'Mercado Pago': mercadoPago,
    'Porto Seguro': porto,
    XP: xp,
};

/** The same invoice as each bank exports it in text. */
export const TEXT_INVOICES = {
    'C6 (CSV)': [
        'Data de Compra;Nome no Cartão;Final do Cartão;Categoria;Descrição;Parcela;Valor (em US$);Cotação (em R$);Valor (em R$)',
        '10/09/2026;PESSOA TESTE;1111;-;"Inclusao de Pagamento    ";Única;0;0;-500.00',
        '05/09/2026;PESSOA TESTE;1111;Supermercados;MERCADO TESTE;Única;0;0;1000.10',
        '12/07/2026;PESSOA TESTE;1111;Casa;MOVEIS TESTE;3/10;0;0;59.30',
        '20/09/2026;PESSOA TESTE;2222;-;POSTO TESTE;Única;0;0;150.00',
        '21/09/2026;PESSOA TESTE;2222;-;ESTORNO LOJA TESTE;Única;0;0;-30.00',
        '22/09/2026;PESSOA TESTE;2222;-;SITE EXTERIOR;Única;4.66;5.36;25.00',
        '22/09/2026;PESSOA TESTE;2222;-;IOF SITE EXTERIOR;Única;0;0;1.00',
    ].join('\r\n'),
    'Inter (CSV)': [
        '﻿"Data","Lançamento","Categoria","Tipo","Valor"',
        '"10/09/2026","PAGAMENTO ON LINE","OUTROS","Pagamento","-R$ 500,00"',
        '"05/09/2026","MERCADO TESTE","SUPERMERCADO","Compra à vista","R$ 1.000,10"',
        '"12/07/2026","MOVEIS TESTE","OUTROS","Parcela 3/10","R$ 59,30"',
        '"20/09/2026","POSTO TESTE","TRANSPORTE","Compra à vista","R$ 150,00"',
        '"21/09/2026","ESTORNO LOJA TESTE","OUTROS","Compra à vista","-R$ 30,00"',
        '"22/09/2026","SITE EXTERIOR","OUTROS","Compra à vista","R$ 25,00"',
        '"22/09/2026","IOF SITE EXTERIOR","OUTROS","Compra à vista","R$ 1,00"',
    ].join('\n'),
    'XP (CSV)': [
        'Data;Estabelecimento;Portador;Valor;Parcela',
        '10/09/2026;Pagamento recebido;PESSOA;R$ -500,00;-',
        '05/09/2026;MERCADO TESTE;PESSOA;R$ 1.000,10;-',
        '12/07/2026;MOVEIS TESTE;PESSOA;R$ 59,30;3 de 10',
        '20/09/2026;POSTO TESTE;PESSOA;R$ 150,00; de 1',
        '21/09/2026;ESTORNO LOJA TESTE;PESSOA;R$ -30,00;-',
        '22/09/2026;SITE EXTERIOR;PESSOA;R$ 25,00;-',
        '22/09/2026;IOF SITE EXTERIOR;PESSOA;R$ 1,00;-',
    ].join('\n'),
    OFX: [
        'OFXHEADER:100',
        'ENCODING:USASCII',
        '<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>',
        ...[
            ['20260910', '500.00', 'PAGAMENTO EFETUADO'],
            ['20260905120000[-3:BRT]', '-1000.10', 'MERCADO TESTE'],
            ['20260712', '-59.30', 'MOVEIS TESTE 03/10'],
            ['20260920', '-150.00', 'POSTO TESTE'],
            ['20260921', '30.00', 'ESTORNO LOJA TESTE'],
            ['20260922', '-25.00', 'SITE EXTERIOR'],
            ['20260922', '-1.00', 'IOF SITE EXTERIOR'],
        ].map(([date, amount, memo]) => `<STMTTRN><TRNTYPE>OTHER<DTPOSTED>${date}<TRNAMT>${amount}<MEMO>${memo}`),
        '</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>',
    ].join('\r\n'),
};
