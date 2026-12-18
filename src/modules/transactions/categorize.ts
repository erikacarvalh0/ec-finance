import type { Prisma, PrismaClient } from '@prisma/client';
import { iconBackgroundFor } from '@/modules/categories/colors';
import { requireRoom } from '@/lib/account-limits';
import { cleanStoreName } from './store-name';

/**
 * Suggests a category for each purchase of an imported invoice, in this order:
 *
 * 1. The category of the user's most recent expense with the same description,
 *    so changing a category once teaches the next invoices.
 * 2. The category printed in the file, when it has one (older Nubank CSVs).
 * 3. Known stores and words ("iFood", "Uber", "Farmácia").
 *
 * 2 and 3 give one of the GROUPS: the user's category with that name (or an
 * equivalent one) is used, and a missing one is created on import. Anything
 * else stays without a category. No external service is involved.
 */

type Group = {
    name: string;
    /** Other names for the same thing: in the user's categories and in Nubank's files. */
    aliases: string[];
    color: string;
    icon: string;
};

const GROUPS = {
    food: {
        name: 'Alimentação',
        aliases: ['Comida', 'Mercado', 'Supermercado', 'Restaurante', 'Restaurantes'],
        color: '#16C6A2',
        icon: 'shopping-cart',
    },
    home: { name: 'Moradia', aliases: ['Casa'], color: '#12BCE5', icon: 'house' },
    transport: { name: 'Transporte', aliases: ['Transportes'], color: '#9B68E8', icon: 'car-front' },
    health: { name: 'Saúde', aliases: ['Farmácia'], color: '#F45AA7', icon: 'heart' },
    streaming: { name: 'Streaming', aliases: ['Streamings', 'Assinaturas'], color: '#EF5350', icon: 'ellipsis' },
    leisure: { name: 'Lazer', aliases: ['Entretenimento', 'Diversão'], color: '#F5A623', icon: 'ellipsis' },
    education: { name: 'Educação', aliases: ['Estudos', 'Cursos'], color: '#3E7BFA', icon: 'briefcase' },
    shopping: {
        name: 'Compras',
        aliases: ['Vestuário', 'Roupas', 'Eletrônicos'],
        color: '#FF7043',
        icon: 'shopping-cart',
    },
    travel: { name: 'Viagem', aliases: ['Viagens'], color: '#12786F', icon: 'ellipsis' },
    pets: { name: 'Pets', aliases: ['Pet'], color: '#8D6E63', icon: 'heart' },
} satisfies Record<string, Group>;
type GroupKey = keyof typeof GROUPS;

/** The first match wins: specific names come before the general words they contain. */
const RULES: [GroupKey, RegExp][] = [
    [
        'streaming',
        /\b(netflix|spotify|disney ?(plus)?|hbo ?max|amazon ?prime\w*|prime video|globoplay|youtube\w*|deezer|crunchyroll|paramount\w*|apple tv|max com|mubi|telecine)\b/,
    ],
    ['food', /\b(uber ?eats|ifood|ifd|rappi|ze delivery|aiqfome)\b/],
    ['shopping', /\b(mercado ?livre|mercado ?pago|livraria|papelaria)\b/],
    ['pets', /\b(petz|cobasi|petlove|pet ?shop|veterinari[ao])\b/],
    ['health', /\b(posto de saude)\b/],
    [
        'transport',
        /\b(uber\w*|99 ?app|99 ?pop|99 ?taxi\w*|cabify|taxi|posto|auto posto|ipiranga|petrobras|combustive(l|is)|estacionamento\w*|estapar|sem parar|conectcar|veloe|pedagio|metro ?rio|bilhete unico|sptrans|bike itau)\b/,
    ],
    [
        'health',
        /\b(farmacia\w*|drogaria\w*|drogasil|droga ?raia|raia drogasil|pague menos|panvel|pacheco|hospital|clinica|laboratorio|odonto\w*|dentista|psicolog\w*|academia|smart ?fit|gympass|wellhub|totalpass)\b/,
    ],
    [
        'travel',
        /\b(airbnb|booking\w*|decolar|hotel|hoteis|pousada|hostel|latam\w*|gol linhas|azul linhas|123 ?milhas|hurb|buser|clickbus)\b/,
    ],
    [
        'leisure',
        /\b(cinema\w*|cinemark|cinepolis|kinoplex|ingresso\w*|sympla|eventim|ticketmaster|teatro|show|steam\w*|playstation|xbox|nintendo)\b/,
    ],
    ['education', /\b(udemy|alura|coursera|duolingo|escola|faculdade|universidade|colegio|curso\w*)\b/],
    [
        'home',
        /\b(aluguel|condominio|enel|sabesp|light|cemig|copel|comgas|leroy merlin|telhanorte|tok ?stok|mobly|madeiramadeira)\b/,
    ],
    [
        'food',
        /\b(super ?mercados?|hiper ?mercados?|mercad(o|inho|ao)|mercearia|hortifruti|sacolao|acougue|carrefour|pao de acucar|assai|atacadao|padaria|panificadora|confeitaria|restaurante|lanchonete|pizzaria|hamburgueria|burger\w*|churrascaria|sushi|bar|cafe|cafeteria|sorveteria|mc ?donald s?|mc ?donalds|subway|starbucks|outback|habibs|bistro)\b/,
    ],
    [
        'shopping',
        /\b(amazon\w*|shopee|shein|aliexpress|magalu|magazine luiza|americanas|casas bahia|kabum|renner|riachuelo|zara|c a modas|hering|centauro|netshoes|nike|adidas|decathlon|sephora)\b/,
    ],
];

const plain = (text: string) =>
    text
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

/** The store behind a line: without the payment processor and its installment number, and a refund under the purchase's own name. */
const storeOf = (description: string) =>
    plain(cleanStoreName(description))
        .replace(/\bparcela \d+( \d+)?$/, '')
        .replace(/^(estorno|reembolso|desconto) d[eo] /, '')
        .trim();

/** A known group for a purchase, from the file's category or its description. */
export function knownGroup(description: string, fileCategory?: string): Group | null {
    if (fileCategory) {
        const name = plain(fileCategory);
        const group = Object.values(GROUPS).find((item) => [item.name, ...item.aliases].some((n) => plain(n) === name));
        if (group) return group;
    }
    const store = storeOf(description);
    const rule = RULES.find(([, words]) => words.test(store));
    return rule ? GROUPS[rule[0]] : null;
}

export type SuggestedCategory = {
    /** Null for one that does not exist yet: the import creates it. */
    id: string | null;
    name: string;
    color: string;
};
type Purchase = { description: string; category?: string };
type Known = {
    categories: readonly { id: string; name: string; color: string }[];
    /** The user's categorized expenses, newest first. */
    history: readonly { description: string; categoryId: string | null }[];
};

export function categorizer({ categories, history }: Known) {
    const byId = new Map(categories.map((category) => [category.id, category]));
    const byName = new Map(categories.map((category) => [plain(category.name), category]));
    const byStore = new Map<string, string>();
    for (const item of history) {
        const store = storeOf(item.description);
        if (store && item.categoryId && !byStore.has(store)) byStore.set(store, item.categoryId);
    }

    return (purchase: Purchase): SuggestedCategory | null => {
        const learned = byId.get(byStore.get(storeOf(purchase.description)) ?? '');
        if (learned) return { id: learned.id, name: learned.name, color: learned.color };
        const group = knownGroup(purchase.description, purchase.category);
        if (!group) return null;
        const own = [group.name, ...group.aliases].map((name) => byName.get(plain(name))).find(Boolean);
        return own
            ? { id: own.id, name: own.name, color: own.color }
            : { id: null, name: group.name, color: group.color };
    };
}

/** Reads what the categorizer needs: the user's expense categories and categorized expenses. */
export async function loadCategorizer(database: Pick<PrismaClient, 'category' | 'expense'>, userId: string) {
    const categories = await database.category.findMany({
        where: { userId, type: 'EXPENSE' },
        select: { id: true, name: true, color: true },
    });
    const history = await database.expense.findMany({
        where: { userId, categoryId: { not: null }, archivedAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 5000,
        select: { description: true, categoryId: true },
    });
    return categorizer({ categories, history });
}

/** Creates the suggested categories that do not exist yet; returns their ids by name. */
export async function createMissingCategories(
    transaction: Pick<Prisma.TransactionClient, 'category'>,
    userId: string,
    suggestions: readonly (SuggestedCategory | null)[],
) {
    const names = new Set(suggestions.flatMap((item) => (item && item.id === null ? [item.name] : [])));
    if (!names.size) return new Map<string, string>();
    await requireRoom(transaction, userId, 'category', names.size);
    const last = await transaction.category.aggregate({
        where: { userId, type: 'EXPENSE' },
        _max: { sortOrder: true },
    });
    const first = (last._max.sortOrder ?? -1) + 1;
    await transaction.category.createMany({
        data: Object.values(GROUPS)
            .filter((group) => names.has(group.name))
            .map(({ name, color, icon }, index) => ({
                userId,
                type: 'EXPENSE' as const,
                name,
                color,
                icon,
                iconBackground: iconBackgroundFor(color),
                sortOrder: first + index,
            })),
        // Another import may have just created the same one.
        skipDuplicates: true,
    });
    const created = await transaction.category.findMany({
        where: { userId, type: 'EXPENSE', name: { in: [...names] } },
        select: { id: true, name: true },
    });
    return new Map(created.map((category) => [category.name, category.id]));
}
