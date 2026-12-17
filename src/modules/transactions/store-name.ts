/** Who processed the payment, printed before the store: "PG *LOJA", "MERCADOPAGO *LOJA", "EBANX*LOJA". */
const PROCESSOR =
    /^((?:estorno|reembolso)(?: d[aeo])? ["“]?)?(?:pg|pag|pagseguro|mp|mercado ?pago|paypal|picpay|sumup|stone|ebanx|dl)\s*\*\s*(?=.*\p{L}{2})/iu;
const IFOOD = /^((?:estorno|reembolso)(?: d[aeo])? ["“]?)?ifd\s*\*\s*(?=.*\p{L}{2})/iu;

/**
 * The store of a purchase, without the payment processor. iFood's code becomes
 * its name: it says what the purchase is. Other text with an asterisk
 * ("PADARIA*Loja") stays as printed.
 */
export const cleanStoreName = (description: string) =>
    description.replace(PROCESSOR, '$1').replace(IFOOD, '$1iFood - ');
