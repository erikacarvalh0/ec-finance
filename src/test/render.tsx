import type { ReactElement, ReactNode } from 'react';
import { render as renderAlone } from '@testing-library/react';
import { Confirmations } from '@/components/FormFeedback';
import { confirmations } from '@/components/FormFeedback/store';

function Layout({ children }: { children: ReactNode }) {
    return (
        <>
            {children}
            <Confirmations />
        </>
    );
}

/** Testing Library's `render` plus the layout's floating confirmation, for tests that read it. */
export function render(ui: ReactElement) {
    // A message of the previous test may still be on.
    const left = confirmations.current();
    if (left) confirmations.dismiss(left.id);
    return renderAlone(ui, { wrapper: Layout });
}
