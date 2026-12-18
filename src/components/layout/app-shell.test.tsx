// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './app-shell';
import { signOut } from 'next-auth/react';

vi.mock('next-auth/react', () => ({ signOut: vi.fn().mockResolvedValue(undefined) }));
const { push, prefetch, pathname } = vi.hoisted(() => ({
    push: vi.fn(),
    prefetch: vi.fn(),
    pathname: { value: '/expenses' },
}));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value, useRouter: () => ({ push, prefetch }) }));
vi.mock('@erikacarvalho/design-system/Header', () => ({
    Header: ({
        links,
        footerContent,
        isFixed,
        logo,
        routerContext,
    }: {
        links: { href: string; text: string; isActive: boolean; icon: ReactNode }[];
        footerContent?: ReactNode;
        isFixed: boolean;
        logo: ReactNode;
        routerContext: (href: string) => void;
    }) => (
        <nav aria-label="Menu principal" data-fixed={isFixed}>
            {logo}
            {links.map((item) => (
                <a
                    key={item.href}
                    href={item.href}
                    onClick={(event) => {
                        event.preventDefault();
                        routerContext(item.href);
                    }}
                    aria-current={item.isActive ? 'page' : undefined}
                >
                    {item.icon}
                    {item.text}
                </a>
            ))}
            {footerContent}
        </nav>
    ),
}));
afterEach(() => {
    cleanup();
    pathname.value = '/expenses';
});

describe('AppShell', () => {
    it('renders one sidebar and places children inside main', () => {
        render(
            <AppShell>
                <h1>Despesas</h1>
            </AppShell>,
        );
        expect(screen.getAllByRole('navigation')).toHaveLength(1);
        expect(screen.getByRole('navigation').getAttribute('data-fixed')).toBe('true');
        expect(screen.getByRole('img', { name: 'Finance' })).toBeTruthy();
        expect(within(screen.getByRole('navigation')).getByTitle('Sair')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Despesas' }).getAttribute('aria-current')).toBe('page');
        expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Despesas' })).toBeTruthy();
    });
    it('starts with a link past the menu, to the page', () => {
        render(<AppShell>Conteúdo</AppShell>);
        const skip = screen.getAllByRole('link')[0];
        expect(skip.textContent).toBe('Pular para o conteúdo');
        expect(skip.getAttribute('href')).toBe('#conteudo');
        expect(screen.getByRole('main').id).toBe('conteudo');
    });
    it('lists the pages in order, with settings and sign-out apart', () => {
        render(<AppShell>Conteúdo</AppShell>);
        const links = screen.getAllByRole('link').filter((link) => link.textContent !== 'Pular para o conteúdo');
        expect(links.map((link) => link.textContent)).toEqual([
            'Visão geral',
            'Entradas',
            'Despesas',
            'Planejamento',
            'Metas',
            'Cartões e faturas',
            'Investimentos',
            'Orçamentos',
            'Relatórios',
        ]);
    });
    it('prefetches every navigation route', () => {
        render(<AppShell>Conteúdo</AppShell>);
        expect(prefetch).toHaveBeenCalledWith('/');
        expect(prefetch).toHaveBeenCalledWith('/expenses');
        expect(prefetch).toHaveBeenCalledWith('/settings');
    });
    it('navigates using the Next router', () => {
        render(<AppShell>Conteúdo</AppShell>);
        fireEvent.click(screen.getByRole('link', { name: 'Entradas' }));
        expect(push).toHaveBeenCalledWith('/incomes');
    });
    it('lists goals and marks it active on a goal page', () => {
        pathname.value = '/goals';
        render(<AppShell>Metas</AppShell>);
        expect(screen.getByRole('link', { name: 'Metas' }).getAttribute('aria-current')).toBe('page');
    });
    it('marks settings as active', () => {
        pathname.value = '/settings';
        render(<AppShell>Configurações</AppShell>);
        expect(screen.getByTitle('Configurações').getAttribute('aria-current')).toBe('page');
        fireEvent.click(screen.getByTitle('Configurações'));
        expect(push).toHaveBeenCalledWith('/settings');
    });
    it('signs out from the shared footer', async () => {
        render(<AppShell>Conteúdo</AppShell>);
        fireEvent.click(screen.getByTitle('Sair'));
        await waitFor(() => expect(signOut).toHaveBeenCalledWith({ redirectTo: '/sign-in' }));
    });
});
