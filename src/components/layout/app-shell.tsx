'use client';

import { useFloatingSelectOptions } from '@/components/select-placement';
import { Confirmations } from '@/components/FormFeedback';
import { Logo } from '@/components/logo';
import { useFocusKeeper } from './focus-keeper';
import { OnboardingChecklist } from '@/components/onboarding';
import type { OnboardingStep } from '@/modules/onboarding/steps';
import { useEffect, type ReactNode } from 'react';
import { Link } from '@erikacarvalho/design-system/Link';
import { signOut } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { Header } from '@erikacarvalho/design-system/Header';
import {
    Dashboard,
    Wallet,
    ArrowDown,
    ArrowUp,
    ChartBar,
    Calendar,
    CreditCard,
    Target,
    Bookmark,
    Logout,
    User,
} from '@erikacarvalho/design-system/Icons';
import styles from './app-shell.module.css';

const navigation = [
    { href: '/', label: 'Visão geral', Icon: Dashboard },
    { href: '/incomes', label: 'Entradas', Icon: ArrowUp },
    { href: '/expenses', label: 'Despesas', Icon: ArrowDown },
    { href: '/forecast', label: 'Planejamento', Icon: Calendar },
    { href: '/goals', label: 'Metas', Icon: Bookmark },
    { href: '/cards', label: 'Cartões e faturas', Icon: CreditCard },
    { href: '/investments', label: 'Investimentos', Icon: Wallet },
    { href: '/budgets', label: 'Orçamentos', Icon: Target },
    { href: '/reports', label: 'Relatórios', Icon: ChartBar },
];
const SETTINGS = '/settings';

/** On phones the menu opens over the page, and the design system leaves it open after a choice. */
const closeMenu = () => {
    const toggle = document.querySelector<HTMLInputElement>('.header__toggle');
    if (toggle?.checked) toggle.click();
};

export function AppShell({
    children,
    onboarding = null,
}: {
    children: ReactNode;
    /** First-steps checklist of a new account; null once it is done. */
    onboarding?: OnboardingStep[] | null;
}) {
    const pathname = usePathname() ?? '';
    const router = useRouter();
    // Header links navigate with router.push (no <Link>), so prefetch the
    // routes up to their loading boundary to make clicks feel instant.
    useEffect(() => {
        [...navigation.map(({ href }) => href), SETTINGS].forEach((href) => router.prefetch(href));
    }, [router]);
    useFloatingSelectOptions();
    useFocusKeeper();
    const go = (href: string) => {
        closeMenu();
        router.push(href);
    };
    const isActive = (href: string) =>
        href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
    const items = navigation.map(({ Icon, href, label }) => ({
        href,
        text: label,
        icon: <Icon />,
        isActive: isActive(href),
    }));
    return (
        <div className="layout">
            {/* The first stop of the keyboard: past the menu, straight to the page (WCAG 2.4.1). */}
            <a className="skip-link" href="#conteudo">
                Pular para o conteúdo
            </a>
            <Header
                isFixed
                title="Finance"
                logo={<Logo negative />}
                logoHref="/"
                links={items}
                routerContext={go}
                footerContent={
                    <div className={styles.footer}>
                        <FooterLink
                            href={SETTINGS}
                            label="Configurações"
                            icon={<User />}
                            isActive={isActive(SETTINGS)}
                            onSelect={() => go(SETTINGS)}
                        />
                        <FooterLink
                            href="/sign-in"
                            label="Sair"
                            icon={<Logout />}
                            onSelect={() => void signOut({ redirectTo: '/sign-in' })}
                        />
                    </div>
                }
            />
            <main id="conteudo" tabIndex={-1}>
                <OnboardingChecklist initialSteps={onboarding} />
                {children}
            </main>
            <Confirmations />
        </div>
    );
}

/** A link with the same markup the Header gives its own items. */
function FooterLink({
    href,
    label,
    icon,
    isActive = false,
    onSelect,
}: {
    href: string;
    label: string;
    icon: ReactNode;
    isActive?: boolean;
    onSelect: () => void;
}) {
    return (
        <Link
            theme="light"
            customClass="header__menu-link"
            preserveHover
            href={href}
            text={label}
            routerContext={onSelect}
            aria-current={isActive ? 'page' : undefined}
        >
            <span className="header__item-icon" aria-hidden="true">
                {icon}
            </span>
            <span>{label}</span>
        </Link>
    );
}
