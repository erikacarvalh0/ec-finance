// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Notice } from '.';

describe('Notice', () => {
    it('renders its message as a note', () => {
        render(
            <Notice>
                Em desenvolvimento. <a href="mailto:a@b.dev">a@b.dev</a>
            </Notice>,
        );
        expect(screen.getByRole('note').textContent).toContain('Em desenvolvimento.');
        expect(screen.getByRole('link', { name: 'a@b.dev' }).getAttribute('href')).toBe('mailto:a@b.dev');
    });
});
