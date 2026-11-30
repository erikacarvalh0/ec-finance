import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const eslintConfig = [
    { ignores: ['.next/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
    ...compat.extends('next/core-web-vitals', 'next/typescript'),
    {
        rules: {
            // Allow intentionally unused parameters when prefixed with "_" (e.g. typed mock signatures).
            '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
        },
    },
    {
        files: ['e2e/**'],
        rules: {
            // Playwright fixtures receive a `use` callback that is not a React hook.
            'react-hooks/rules-of-hooks': 'off',
        },
    },
];

export default eslintConfig;
