'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { visitedPage, type OnboardingStep } from '@/modules/onboarding/steps';
import { useLiveListAdds } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import styles from './index.module.css';

/** Time on the categories or cards page before that step counts as done. */
export const ONBOARDING_DWELL_MS = 2000;

/**
 * First-steps checklist above every page of a new account. Each navigation
 * tells the server which page was opened, and the answer is the checklist as
 * it stands; null means every step is done, and the checklist goes away.
 * Categories and cards are told only after 2s on the page, so passing through
 * them does not count. A new income or expense marks its step on screen right away.
 */
export function OnboardingChecklist({ initialSteps }: { initialSteps: OnboardingStep[] | null }) {
    const pathname = usePathname() ?? '';
    const [steps, setSteps] = useState(initialSteps);
    const [rendered, setRendered] = useState(initialSteps);
    const active = steps !== null;

    // A server render after a save (revalidated page, router.refresh) brings the checklist as it stands.
    if (initialSteps !== rendered) {
        setRendered(initialSteps);
        setSteps(initialSteps);
    }

    // A new income or expense shows its step as done right away; the next server render confirms it.
    useLiveListAdds((key) => {
        const id = key === LIVE_LISTS.incomes ? 'incomes' : key === LIVE_LISTS.expenses ? 'expenses' : null;
        if (id)
            setSteps((current) => current?.map((step) => (step.id === id ? { ...step, done: true } : step)) ?? null);
    });

    useEffect(() => {
        if (!active) return;
        const controller = new AbortController();
        const page = visitedPage(pathname);
        const dwell = page === 'categories' || page === 'cards' ? ONBOARDING_DWELL_MS : 0;
        const timer = setTimeout(() => recordVisit(pathname, controller.signal, setSteps), dwell);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [pathname, active]);

    if (!steps) return null;
    const remaining = steps.filter((step) => !step.done).length;
    if (remaining === 0) return null;

    return (
        <details className={styles.onboarding}>
            <summary>
                <span className={styles.title}>
                    Você está a {remaining} {remaining === 1 ? 'passo' : 'passos'} de organizar sua vida financeira
                </span>
                <span className={styles.count}>
                    {steps.length - remaining} de {steps.length} concluídas
                </span>
            </summary>
            <ol className={styles.steps}>
                {steps.map((step, index) => (
                    <li key={step.id} className={step.done ? styles.done : undefined}>
                        <span className={styles.marker} aria-hidden="true">
                            {step.done ? '✓' : index + 1}
                        </span>
                        <span>
                            <Link href={step.href}>{step.label}</Link>
                            {step.done ? <span className="visually-hidden"> (concluída)</span> : null}
                        </span>
                    </li>
                ))}
            </ol>
        </details>
    );
}

/** Tells the server the page was opened; the answer is the checklist as it stands. */
function recordVisit(pathname: string, signal: AbortSignal, setSteps: (steps: OnboardingStep[] | null) => void) {
    fetch('/api/onboarding', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathname }),
        signal,
    })
        .then((response) => (response.ok ? response.json() : null))
        .then((body: { steps: OnboardingStep[] | null } | null) => {
            if (body) setSteps(body.steps);
        })
        .catch(() => {
            // Offline or aborted: keep the checklist as it was.
        });
}
