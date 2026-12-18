import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Button, Card } from '@/components/ecds-v1/compat';
import { LegalLinks } from '@/components/legal/legal-page';
import { Logo } from '@/components/logo';
import { auth, signIn } from '@/lib/auth';

export const metadata: Metadata = { title: 'Entrar | Finance' };

export const dynamic = 'force-dynamic';

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
    const session = await auth();

    if (session?.user?.id) {
        redirect('/');
    }

    const { error } = await searchParams;
    const errorMessage =
        error === 'OAuthAccountNotLinked'
            ? 'Entre com a mesma conta Google que você usou da primeira vez.'
            : error === 'SignupLimit'
              ? 'Muitas contas novas foram criadas hoje a partir desta rede. Tente de novo amanhã ou use outra conexão.'
              : error
                ? 'Não foi possível entrar. Tente novamente.'
                : null;

    return (
        <main className="auth-page">
            <Card className="auth-card" padding="lg">
                <Logo />
                <h1>Acesse sua conta</h1>
                <p>Acompanhe suas finanças mês a mês e alcance os seus objetivos.</p>

                {errorMessage && <p role="alert">{errorMessage}</p>}

                <form
                    action={async () => {
                        'use server';

                        await signIn('google', {
                            redirectTo: '/',
                        });
                    }}
                >
                    <Button type="submit">Continuar com Google</Button>
                </form>
                <p className="auth-legal">
                    Ao continuar, você concorda com os <LegalLinks />.
                </p>
            </Card>
        </main>
    );
}
