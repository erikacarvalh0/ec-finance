# Emojis as category icons

Status: approved on 2026-12-30
Type: feature

## Problem

Categories had 9 icons, chosen by names in English. Several were plain symbols (`⌂`, `▣`, `▰`), and the generic one looked like an icon that failed to load.

## Rules and examples

| Situation | Expected result |
| --- | --- |
| Search for "cachorro" | 🐶 and 🐾 |
| The search finds nothing | "Nenhum emoji encontrado", and the chosen one stays |
| New category with no emoji chosen | 🏷️ |
| "Streaming", with the generic icon | 📺, by its name |
| A category with the heart and no known name | ❤️, by its old icon |

## Decisions

- About 130 emojis useful for finances, searched in Portuguese, not the thousands of a keyboard.
- Each device draws its own emojis (Apple, Google), so pages load no extra font or images.
- A migration changes the icon of the current categories, and of the default ones of new accounts. Names, colors and records do not change.
- They show in Configurações and in the budgets of Visão geral.

## Out of scope

- Uploading an image.
- The emoji in the category badges of the tables.

## Done when

- [x] Tests cover the search, the form and the default categories
- [x] The migration is checked on a copy of the old icons
- [x] Checked on a phone; Prettier, ESLint, types and the full e2e suite pass
