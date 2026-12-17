import { describe, expect, it } from 'vitest';
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error';
import { APP_UPDATED_MESSAGE, errorText } from './error-text';

describe('errorText', () => {
    it("explains Next.js's missing Server Action error", () => {
        const error = new UnrecognizedActionError('Server Action "60ce" was not found on the server.');
        expect(errorText(error, 'Falhou.')).toBe(APP_UPDATED_MESSAGE);
    });

    it('keeps the message of other errors', () => {
        expect(errorText(new Error('Informe a data.'), 'Falhou.')).toBe('Informe a data.');
    });

    it('falls back without a message', () => {
        expect(errorText(new Error(), 'Falhou.')).toBe('Falhou.');
        expect(errorText('x', 'Falhou.')).toBe('Falhou.');
    });
});
