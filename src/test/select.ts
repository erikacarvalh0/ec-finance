import { within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/**
 * Picks an option in an ECDS Select (combobox + listbox) by its visible label.
 * Native `user.selectOptions` does not work because ECDS does not render a <select>.
 */
export async function chooseOption(user: UserEvent, combobox: HTMLElement, optionLabel: string | RegExp) {
    await user.click(combobox);
    const listboxId = combobox.getAttribute('aria-controls');
    const listbox = listboxId ? document.getElementById(listboxId) : null;
    if (!listbox) throw new Error('ECDS Select listbox did not open');
    await user.click(within(listbox).getByRole('option', { name: optionLabel }));
}
