'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { CATEGORY_EMOJIS, searchCategoryEmojis } from '@/modules/categories/emojis';
import styles from './index.module.css';

/** A grid of emojis with a search in Portuguese. The Tab key stops once in the grid; the arrows move inside it. */
export function EmojiPicker({ value, onChange }: { value: string; onChange: (emoji: string) => void }) {
    const [query, setQuery] = useState('');
    const searchId = useId();
    const grid = useRef<HTMLDivElement>(null);
    const found = searchCategoryEmojis(query);
    // The chosen emoji is the one Tab reaches, or the first one when the search leaves it out.
    const reachable = found.some(([emoji]) => emoji === value) ? value : found[0]?.[0];
    const label = CATEGORY_EMOJIS.find(([emoji]) => emoji === value)?.[1];

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        const options = [...(grid.current?.querySelectorAll('button') ?? [])];
        const from = options.indexOf(event.target as HTMLButtonElement);
        if (from < 0) return;
        event.preventDefault();
        const next = (from + step + options.length) % options.length;
        options[next].focus();
        onChange(found[next][0]);
    }

    return (
        <div className={styles.picker}>
            <label htmlFor={searchId} className={styles.label}>
                Emoji
            </label>
            <input
                id={searchId}
                type="search"
                className={styles.search}
                placeholder="Busque: casa, viagem, roupa…"
                autoComplete="off"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                    // Enter in a search does not save the category.
                    if (event.key === 'Enter') event.preventDefault();
                }}
            />
            {found.length > 0 ? (
                <div ref={grid} role="radiogroup" aria-label="Emoji" className={styles.grid} onKeyDown={handleKeyDown}>
                    {found.map(([emoji, name]) => (
                        <button
                            key={emoji}
                            type="button"
                            role="radio"
                            aria-checked={emoji === value}
                            aria-label={name}
                            title={name}
                            tabIndex={emoji === reachable ? 0 : -1}
                            className={styles.option}
                            onClick={() => onChange(emoji)}
                        >
                            {emoji}
                        </button>
                    ))}
                </div>
            ) : (
                <p role="status" className={styles.empty}>
                    Nenhum emoji encontrado. {label && `Continua escolhido: ${label}.`}
                </p>
            )}
            <input type="hidden" name="icon" value={value} />
        </div>
    );
}
