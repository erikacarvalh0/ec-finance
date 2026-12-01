import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
    { ignores: ['.next/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
    ...nextVitals,
    ...nextTypescript,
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
