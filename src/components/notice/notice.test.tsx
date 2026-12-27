// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Notice } from '.';

describe('Notice', () => {
    afterEach(cleanup);

    it('renders its message as a note', () => {
        render(
            <Notice>
                Em desenvolvimento. <a href="mailto:a@b.dev">a@b.dev</a>
            </Notice>,
        );
        expect(screen.getByRole('note').textContent).toContain('Em desenvolvimento.');
        expect(screen.getByRole('link', { name: 'a@b.dev' }).getAttribute('href')).toBe('mailto:a@b.dev');
    });

    it('explains how a page works with the info tone', () => {
        render(<Notice tone="info">Compras no cartão contam no mês em que a fatura vence.</Notice>);
        expect(screen.getByRole('note').className).toMatch(/info/);
    });
});
