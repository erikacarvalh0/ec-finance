// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRef, useState } from 'react';
import { AppDialog } from '.';

beforeAll(() => {
    // jsdom has no modal dialogs. Like browsers, move focus into the dialog on open.
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
        this.querySelector<HTMLElement>('button')?.focus();
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const dialog = () => document.querySelector('dialog')!;
const closeButton = () => document.querySelector<HTMLButtonElement>('.dialog__close')!;
const pressEscape = () => act(() => void dialog().dispatchEvent(new Event('cancel', { cancelable: true })));
const nextFrame = () => act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));

function Harness(props: Partial<Parameters<typeof AppDialog>[0]>) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button onClick={() => setOpen(true)}>Abrir</button>
            {open && (
                <AppDialog title="Nova entrada" onClose={() => setOpen(false)} {...props}>
                    <input aria-label="Descrição" name="description" />
                    <input aria-label="Valor" name="amount" />
                </AppDialog>
            )}
        </>
    );
}

describe('AppDialog', () => {
    it('is labelled by its title and labels the close button', () => {
        render(
            <AppDialog title="Nova entrada" onClose={() => {}}>
                conteúdo
            </AppDialog>,
        );
        expect(screen.getByRole('dialog', { name: 'Nova entrada' })).toBeTruthy();
        expect(closeButton().getAttribute('aria-label')).toBe('Fechar');
    });

    it('focuses the first field, or the initialFocus selector', () => {
        render(<Harness />);
        fireEvent.click(screen.getByText('Abrir'));
        expect(document.activeElement).toBe(screen.getByLabelText('Descrição'));
        cleanup();

        render(<Harness initialFocus='input[name="amount"]' />);
        fireEvent.click(screen.getByText('Abrir'));
        expect(document.activeElement).toBe(screen.getByLabelText('Valor'));
    });

    it('closes from the close button and from Escape', () => {
        const onClose = vi.fn();
        render(
            <AppDialog title="T" onClose={onClose}>
                x
            </AppDialog>,
        );
        fireEvent.click(closeButton());
        pressEscape();
        expect(onClose).toHaveBeenCalledTimes(2);
    });

    it('Escape with a Select list open closes only the list', () => {
        const onClose = vi.fn();
        function WithList() {
            const [open, setOpen] = useState(true);
            return open ? <div className="option__bg" onClick={() => setOpen(false)} /> : null;
        }
        render(
            <AppDialog title="T" onClose={onClose}>
                <WithList />
            </AppDialog>,
        );
        pressEscape();
        expect(onClose).not.toHaveBeenCalled();
        expect(document.querySelector('.option__bg')).toBeNull();
        pressEscape();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('asks before discarding unsaved changes', () => {
        const onClose = vi.fn();
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        render(
            <AppDialog title="T" onClose={onClose} isDirty={() => true}>
                x
            </AppDialog>,
        );
        fireEvent.click(closeButton());
        expect(confirm).toHaveBeenCalledWith('Descartar alterações não salvas?');
        expect(onClose).not.toHaveBeenCalled();
        confirm.mockReturnValue(true);
        pressEscape();
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('stays open while busy', () => {
        const onClose = vi.fn();
        render(
            <AppDialog title="T" onClose={onClose} busy>
                x
            </AppDialog>,
        );
        fireEvent.click(closeButton());
        pressEscape();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('returns focus to the opener, or to returnFocusTo', async () => {
        render(<Harness />);
        const opener = screen.getByText('Abrir');
        opener.focus();
        fireEvent.click(opener);
        fireEvent.click(closeButton());
        await nextFrame();
        expect(document.activeElement).toBe(opener);
        cleanup();

        const target = createRef<HTMLButtonElement>();
        render(
            <>
                <button ref={target}>Menu</button>
                <Harness returnFocusTo={target} />
            </>,
        );
        fireEvent.click(screen.getByText('Abrir'));
        fireEvent.click(closeButton());
        await nextFrame();
        expect(document.activeElement).toBe(target.current);
    });

    it('keeps Tab inside the dialog', () => {
        render(<Harness />);
        fireEvent.click(screen.getByText('Abrir'));
        const last = screen.getByLabelText('Valor');
        last.focus();
        fireEvent.keyDown(dialog(), { key: 'Tab' });
        expect(document.activeElement).toBe(closeButton());
    });
});
