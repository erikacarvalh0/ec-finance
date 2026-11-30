import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    esbuild: {
        jsx: 'automatic',
    },
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    test: {
        environment: 'node',
        clearMocks: true,
        include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
        exclude: ['src/**/*.integration.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/modules/**/*.ts', 'src/lib/**/*.ts', 'src/app/api/**/*.ts'],
            exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
            // Measured on widening the scope: lines/statements 77.77%, functions 85.99%, branches 85.34%.
            thresholds: {
                lines: 76,
                functions: 84,
                branches: 83,
                statements: 76,
            },
        },
    },
});
