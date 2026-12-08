import { redirect } from 'next/navigation';
import { Button, Card } from '@/components/ecds-v1/compat';
import { auth, signIn } from '@/lib/auth';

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
            : error
              ? 'Não foi possível entrar. Tente novamente.'
              : null;

    return (
        <main className="auth-page">
            <Card className="auth-card" padding="lg">
                <p className="eyebrow">BOAS-VINDAS AO EC FINANCE</p>
                <h1>Acesse sua conta</h1>
                <p>
                    Entre com segurança para acompanhar suas finanças. Suas contas bancárias ainda não estão conectadas.
                </p>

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
            </Card>
        </main>
    );
}
