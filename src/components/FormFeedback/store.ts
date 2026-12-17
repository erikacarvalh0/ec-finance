/** The confirmation on screen. `id` changes on every call, so an equal message shows again. */
export type Confirmation = { id: number; message: string };

let current: Confirmation | null = null;
const listeners = new Set<() => void>();

function set(next: Confirmation | null) {
    current = next;
    listeners.forEach((listener) => listener());
}

/**
 * Shows "saved" at the bottom of the page, above everything. It lives in the
 * layout, so it stays on screen when the dialog or the row that saved is gone.
 */
export function confirmSaved(message: string) {
    if (message.trim()) set({ id: (current?.id ?? 0) + 1, message });
}

export const confirmations = {
    subscribe(listener: () => void) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
    },
    current: () => current,
    /** Hides this confirmation, unless a newer one took its place. */
    dismiss(id: number) {
        if (current?.id === id) set(null);
    },
};
