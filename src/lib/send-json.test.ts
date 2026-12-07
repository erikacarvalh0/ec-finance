import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendJson } from './send-json';

afterEach(() => {
    vi.unstubAllGlobals();
});

function stubFetch(response: Partial<Response>) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

describe('sendJson', () => {
    it('posts a same-origin JSON body by default', async () => {
        const fetchMock = stubFetch({ ok: true });

        await sendJson('/api/goals', { body: { name: 'Viagem' }, errorMessage: 'Falhou.' });

        expect(fetchMock).toHaveBeenCalledWith('/api/goals', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Viagem' }),
        });
    });

    it('sends no body or content type when body is omitted', async () => {
        const fetchMock = stubFetch({ ok: true });

        await sendJson('/api/item', { method: 'DELETE', errorMessage: 'Falhou.' });

        expect(fetchMock).toHaveBeenCalledWith('/api/item', {
            method: 'DELETE',
            credentials: 'same-origin',
        });
    });

    it('throws the API error message when present', async () => {
        stubFetch({ ok: false, json: async () => ({ error: 'Categoria já existe.' }) });

        await expect(sendJson('/api/categories', { body: {}, errorMessage: 'Falhou.' })).rejects.toThrow(
            'Categoria já existe.',
        );
    });

    it('falls back to the given message when the API body has no error', async () => {
        stubFetch({
            ok: false,
            json: async () => {
                throw new SyntaxError('not json');
            },
        });

        await expect(sendJson('/api/categories', { body: {}, errorMessage: 'Falhou.' })).rejects.toThrow('Falhou.');
    });

    it('ignores the API error message when preferApiError is false', async () => {
        const json = vi.fn(async () => ({ error: 'Internal detail' }));
        stubFetch({ ok: false, json });

        await expect(
            sendJson('/api/goals', {
                body: {},
                errorMessage: 'Não foi possível cadastrar a meta.',
                preferApiError: false,
            }),
        ).rejects.toThrow('Não foi possível cadastrar a meta.');
        expect(json).not.toHaveBeenCalled();
    });

    it('returns the response so callers can read its JSON', async () => {
        stubFetch({ ok: true, json: async () => ({ copied: 2 }) });

        const response = await sendJson('/api/budgets/copy-previous', { body: {}, errorMessage: 'Falhou.' });

        expect(await response.json()).toEqual({ copied: 2 });
    });
});
