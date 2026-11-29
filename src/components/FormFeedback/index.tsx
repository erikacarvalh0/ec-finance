'use client';

import { useState } from 'react';
import styles from './index.module.css';

export function useFormConfirmation() {
    const [message, setMessage] = useState('');
    return { message, confirm: setMessage, clear: () => setMessage('') };
}

export function FormFeedback({ message, className }: { message: string; className?: string }) {
    return (
        <div role="status" aria-atomic="true" className={[styles['form-feedback'], className].filter(Boolean).join(' ')}>
            {message.trim() && (
                <div className={styles['form-feedback__banner']}>
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
                        <circle cx="10" cy="10" r="8" />
                        <path d="m6 10 2.5 2.5L14 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span>{message}</span>
                </div>
            )}
        </div>
    );
}
