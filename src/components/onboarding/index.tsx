'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { OnboardingStep } from '@/modules/onboarding/steps';
import styles from './index.module.css';

/**
 * First-steps checklist above every page of a new account. Each navigation
 * tells the server which page was opened, and the answer is the checklist as
 * it stands; null means every step is done, and the checklist goes away.
 */
export function OnboardingChecklist({ initialSteps }: { initialSteps: OnboardingStep[] | null }) {
    const pathname = usePathname() ?? '';
    const [steps, setSteps] = useState(initialSteps);
    const active = steps !== null;

    useEffect(() => {
        if (!active) return;
        const controller = new AbortController();
        fetch('/api/onboarding', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pathname }),
            signal: controller.signal,
        })
            .then((response) => (response.ok ? response.json() : null))
            .then((body: { steps: OnboardingStep[] | null } | null) => {
                if (body) setSteps(body.steps);
            })
            .catch(() => {
                // Offline or aborted: keep the checklist as it was.
            });
        return () => controller.abort();
    }, [pathname, active]);

    if (!steps) return null;
    const remaining = steps.filter((step) => !step.done).length;
    if (remaining === 0) return null;
    const othersDone = steps.slice(0, -1).every((step) => step.done);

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
                            {step.id === 'overview' && !step.done && !othersDone ? (
                                <span className={styles.hint}>
                                    Conclua as etapas anteriores e depois abra a Visão geral.
                                </span>
                            ) : null}
                        </span>
                    </li>
                ))}
            </ol>
        </details>
    );
}
