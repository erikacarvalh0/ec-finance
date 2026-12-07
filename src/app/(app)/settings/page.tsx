import { User, Target, Wallet, Info } from '@erikacarvalho/react/Icons';
import { SecuritySettings } from '@/components/SecuritySettings';
import { getSecuritySettings } from '@/modules/settings/security';
import { PreferencesSettings } from '@/components/PreferencesSettings';
import { getPreferences } from '@/modules/settings/preferences';
import { CategorySettings } from '@/components/CategorySettings';
import { listManagedCategories } from '@/modules/categories/management';
import { prisma } from '@/lib/prisma';
import { SettingsLayout, SettingsGrid } from '@/components/SettingsLayout';
import { SettingsHeader } from '@/components/SettingsHeader';
import { ProfileSettings } from '@/components/ProfileSettings';
import { SettingsCard } from '@/components/SettingsCard';
import { requirePageUser } from '@/lib/auth/require-user';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
    const user = await requirePageUser();

    const [categories, preferences, security] = await Promise.all([
        listManagedCategories(prisma, user.id),
        getPreferences(prisma, user.id),
        getSecuritySettings(prisma, user.id),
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
                <SettingsCard
                    id="preferences-title"
                    title="Preferências"
                    description="Personalize a experiência do Finanças."
                    icon={<Target />}
                >
                    <PreferencesSettings initialPreferences={preferences} />
                </SettingsCard>
                <SettingsCard
                    id="categories-title"
                    title="Categorias"
                    description="Gerencie as categorias de receitas e despesas."
                    icon={<Wallet />}
                >
                    <CategorySettings initialCategories={categories} />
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
        </SettingsLayout>
    );
}
