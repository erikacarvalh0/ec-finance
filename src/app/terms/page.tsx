import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { ContactLine, LegalPage } from '@/components/legal/legal-page';

export const metadata: Metadata = { title: 'Termos de uso | EC Finance' };

export default async function TermsPage() {
    // Rendered per request: the CSP (src/proxy.ts) needs a fresh nonce on the page's scripts.
    await connection();

    return (
        <LegalPage title="Termos de uso" updatedOn="16 de dezembro de 2026">
            <p>Ao entrar no EC Finance, você concorda com estes termos. Se não concordar, não use o app.</p>

            <h2>O que é o EC Finance</h2>
            <p>
                Um app gratuito para registrar e acompanhar as suas finanças pessoais. Ele não é um banco, não movimenta
                dinheiro e não tem vínculo com o Nubank nem com outras instituições citadas.
            </p>

            <h2>O app não dá conselho financeiro</h2>
            <p>
                Previsões, projeções e relatórios são estimativas feitas com o que você registrou. Eles não são
                recomendação de investimento, e as decisões são suas. Confira os valores com o seu banco antes de pagar
                ou investir.
            </p>

            <h2>A sua conta</h2>
            <ul>
                <li>Você precisa ter 18 anos ou mais.</li>
                <li>O acesso é pela sua conta Google. Cuide dela e saia do app em aparelhos que não são seus.</li>
                <li>Os dados que você registra são seus, e você responde por eles.</li>
            </ul>

            <h2>O que não é permitido</h2>
            <ul>
                <li>Tentar acessar dados de outras pessoas ou burlar a segurança do app.</li>
                <li>Criar contas em massa, usar robôs ou sobrecarregar o serviço.</li>
                <li>Usar o app para atividades ilegais.</li>
            </ul>
            <p>Contas que fizerem isso podem ser bloqueadas ou excluídas.</p>

            <h2>Limites e disponibilidade</h2>
            <p>
                Há limites de uso por conta, bem acima do uso normal. O app é oferecido como está: ele pode ter erros,
                ficar fora do ar, mudar ou ser encerrado. Guarde uma cópia do que for importante para você. Nada nestes
                termos retira os direitos que a lei garante a você.
            </p>

            <h2>Encerrar a conta</h2>
            <p>Você pode excluir a sua conta quando quiser, em Configurações → Excluir conta.</p>

            <h2>Mudanças e contato</h2>
            <p>
                Se estes termos mudarem, a nova versão aparece aqui com a data atualizada. Vale a lei brasileira. Veja
                também a <Link href="/privacy">Política de privacidade</Link>.
            </p>
            <ContactLine />
        </LegalPage>
    );
}
