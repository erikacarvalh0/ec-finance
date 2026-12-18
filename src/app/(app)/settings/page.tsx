import type { Metadata } from 'next';
import { User, Wallet, Info, Trash } from '@erikacarvalho/design-system/Icons';
import { SecuritySettings } from '@/components/SecuritySettings';
import { getSecuritySettings } from '@/modules/settings/security';
import { signedInRecently } from '@/lib/auth/recent-sign-in';
import { CategorySettings } from '@/components/CategorySettings';
import { listManagedCategories } from '@/modules/categories/management';
import { prisma } from '@/lib/prisma';
import { SettingsLayout, SettingsGrid } from '@/components/SettingsLayout';
import { SettingsHeader } from '@/components/SettingsHeader';
import { ProfileSettings } from '@/components/ProfileSettings';
import { SettingsCard } from '@/components/SettingsCard';
import { DeleteAccount } from '@/components/DeleteAccount';
import { LegalLinks } from '@/components/legal/legal-page';
import { requirePageUser } from '@/lib/auth/require-user';

export const metadata: Metadata = { title: 'Configurações | Finance' };

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
    const user = await requirePageUser();

    const [categories, security, recent] = await Promise.all([
        listManagedCategories(prisma, user.id),
        getSecuritySettings(prisma, user.id),
        signedInRecently(),
    ]);

    return (
        <SettingsLayout>
            <SettingsHeader />
            <SettingsGrid>
                <SettingsCard
                    id="profile-title"
                    title="Perfil"
                    description="Atualize suas informações pessoais."
                    icon={<User />}
                >
                    <ProfileSettings name={user.name ?? null} email={user.email ?? null} />
                </SettingsCard>
                {/*
                  Preferências (moeda, tema, lembretes, resumo mensal) ficam fora da tela até terem efeito.
                  O componente PreferencesSettings, a API e os dados salvos continuam; ver #219.
                */}
                <SettingsCard
                    id="categories-title"
                    title="Categorias"
                    description="Gerencie as categorias de receitas e despesas."
                    icon={<Wallet />}
                >
                    <CategorySettings initialCategories={categories} />
                </SettingsCard>
                <SettingsCard
                    id="delete-account-title"
                    title="Excluir conta"
                    description="Apague sua conta e todos os seus dados."
                    icon={<Trash />}
                >
                    <DeleteAccount signedInRecently={recent} />
                </SettingsCard>
                <SettingsCard
                    id="security-title"
                    title="Segurança"
                    description="Gerencie o acesso à sua conta."
                    icon={<Info />}
                >
                    <SecuritySettings googleConnected={security.googleConnected} />
                </SettingsCard>
            </SettingsGrid>
            <p className="auth-legal">
                Leia os <LegalLinks />.
            </p>
        </SettingsLayout>
    );
}
