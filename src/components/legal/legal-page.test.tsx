// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ContactLine } from './legal-page';

afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
});

describe('ContactLine', () => {
    it('links the configured address', () => {
        vi.stubEnv('CONTACT_EMAIL', 'contato@example.test');
        render(<ContactLine />);
        expect(screen.getByRole('link').getAttribute('href')).toBe('mailto:contato@example.test');
    });

    it('shows nothing without one', () => {
        vi.stubEnv('CONTACT_EMAIL', '');
        expect(render(<ContactLine />).container.innerHTML).toBe('');
    });
});
