import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { ContactLine, LegalPage } from '@/components/legal/legal-page';

export const metadata: Metadata = { title: 'Política de privacidade | EC Finance' };

export default async function PrivacyPage() {
    // Rendered per request: the CSP (src/proxy.ts) needs a fresh nonce on the page's scripts.
    await connection();

    return (
        <LegalPage title="Política de privacidade" updatedOn="16 de dezembro de 2026">
            <p>
                O EC Finance é um projeto de Erika Carvalho para organizar finanças pessoais. Esta página explica quais
                dados guardamos, para quê e como você pode apagá-los, de acordo com a Lei Geral de Proteção de Dados
                (LGPD, Lei nº 13.709/2018).
            </p>

            <h2>Quais dados guardamos</h2>
            <ul>
                <li>
                    <strong>Da sua conta Google:</strong> nome, e-mail, foto e os códigos técnicos do login. Não
                    recebemos a sua senha.
                </li>
                <li>
                    <strong>O que você registra:</strong> despesas, entradas, cartões, faturas, investimentos,
                    orçamentos, metas e categorias.
                </li>
                <li>
                    <strong>Da fatura importada:</strong> só as compras que você confirma. O arquivo é lido para montar
                    a prévia e não fica guardado, nem a senha do PDF, quando ele tem uma.
                </li>
                <li>
                    <strong>Dados técnicos:</strong> as sessões abertas, a contagem de acessos e registros de erros.
                    Quando uma conta é criada, guardamos um código gerado a partir do endereço IP, e não o próprio
                    endereço, para evitar cadastros em massa.
                </li>
            </ul>
            <p>
                Não pedimos senha de banco, não nos conectamos à sua conta bancária e não movimentamos o seu dinheiro.
            </p>

            <h2>Para que usamos</h2>
            <ul>
                <li>Para o app funcionar: identificar você e mostrar os seus registros e relatórios.</li>
                <li>Para proteger o serviço contra abuso e corrigir erros.</li>
            </ul>
            <p>
                Não vendemos os seus dados, não mostramos anúncios e não usamos os seus registros financeiros para
                publicidade.
            </p>

            <h2>Com quem os dados são compartilhados</h2>
            <p>Só com os serviços que fazem o app funcionar, que podem processar dados no Brasil e em outros países:</p>
            <ul>
                <li>
                    <strong>Google:</strong> faz o login e fornece as fontes de texto das páginas.
                </li>
                <li>
                    <strong>Vercel:</strong> hospeda o app e recebe os dados técnicos de cada acesso, como o endereço
                    IP.
                </li>
                <li>
                    <strong>Neon:</strong> hospeda o banco de dados.
                </li>
            </ul>
            <p>Também podemos compartilhar dados se a lei ou uma ordem judicial exigir.</p>

            <h2>Cookies</h2>
            <p>Usamos só os cookies necessários para o login. Não há cookies de publicidade nem de rastreamento.</p>

            <h2>Por quanto tempo guardamos</h2>
            <p>
                Enquanto a sua conta existir. Você pode apagar tudo em Configurações → Excluir conta: os dados saem do
                app na hora. Cópias de segurança do banco podem guardá-los por mais algum tempo, até serem apagadas.
            </p>

            <h2>Os seus direitos</h2>
            <p>
                Você pode pedir para confirmar, acessar, corrigir, receber em outro formato ou apagar os seus dados, e
                tirar dúvidas sobre o uso deles. Boa parte disso já pode ser feita no próprio app. Se achar que o seu
                pedido não foi atendido, você também pode procurar a Autoridade Nacional de Proteção de Dados (ANPD).
            </p>
            <ContactLine />

            <h2>Mudanças nesta política</h2>
            <p>
                Se esta política mudar, a nova versão aparece aqui com a data atualizada. Veja também os{' '}
                <Link href="/terms">Termos de uso</Link>.
            </p>
        </LegalPage>
    );
}
