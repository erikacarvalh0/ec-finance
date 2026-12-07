'use client';
import { useEffect, type MouseEvent, type ReactNode } from 'react';
import { Button } from '@erikacarvalho/react/Button';
import { signOut } from 'next-auth/react';
import { usePathname, useRouter } from 'next/navigation';
import { Header } from '@erikacarvalho/react/Header';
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
} from '@erikacarvalho/react/Icons';

const navigation = [
    { href: '/', label: 'Visão geral', Icon: Dashboard },
    { href: '/expenses', label: 'Despesas', Icon: ArrowDown },
    { href: '/incomes', label: 'Entradas', Icon: ArrowUp },
    { href: '/investments', label: 'Investimentos', Icon: Wallet },
    { href: '/forecast', label: 'Planejamento', Icon: Calendar },
    { href: '/cards', label: 'Cartões e faturas', Icon: CreditCard },
    { href: '/budgets', label: 'Orçamentos', Icon: Target },
    { href: '/goals', label: 'Metas', Icon: Bookmark },
    { href: '/reports', label: 'Relatórios', Icon: ChartBar },
    { href: '/settings', label: 'Configurações', Icon: User },
];

/**
 * The DS Header opens its (mobile) menu when a link gains focus, and that
 * re-render remounts the link's text. A mouse press focuses the link, so the
 * text under the pointer is replaced before the release and the browser never
 * fires `click`: the first click on a menu item was lost (#171). Keeping the
 * focus where it is on mouse presses avoids the re-render; keyboard focus
 * still opens the menu.
 */
function keepFocusOnMenuClick(event: MouseEvent<HTMLDivElement>) {
    if (event.button === 0 && (event.target as HTMLElement).closest('.header__menu-link')) event.preventDefault();
}

export function AppShell({ children }: { children: ReactNode }) {
    const pathname = usePathname() ?? '';
    const router = useRouter();
    // Header links navigate with router.push (no <Link>), so prefetch the
    // routes up to their loading boundary to make clicks feel instant.
    useEffect(() => {
        navigation.forEach(({ href }) => router.prefetch(href));
    }, [router]);
    const items = navigation.map(({ Icon, href, label }) => ({
        href,
        text: label,
        icon: <Icon />,
        isActive: href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'),
    }));
    return (
        <div className="layout" onMouseDownCapture={keepFocusOnMenuClick}>
            <Header
                isFixed
                title="EC Finance"
                logo={<span>ec finance.</span>}
                logoHref="/"
                links={items}
                routerContext={(href: string) => router.push(href)}
                footerContent={
                    <Button
                        theme="neutral"
                        type="button"
                        action={() => {
                            void signOut({ redirectTo: '/sign-in' });
                        }}
                    >
                        <Logout aria-hidden="true" /> Sair
                    </Button>
                }
            />
            <main>{children}</main>
        </div>
    );
}
