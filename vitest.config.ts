import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    oxc: {
        jsx: { runtime: 'automatic' },
    },
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    test: {
        environment: 'node',
        clearMocks: true,
        // Clears timers left by components of a finished test file (see the file).
        setupFiles: ['src/test/pending-timers.ts'],
        include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
        exclude: ['src/**/*.integration.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/modules/**/*.ts', 'src/lib/**/*.ts', 'src/app/api/**/*.ts'],
            exclude: ['src/**/*.test.ts', 'src/**/*.d.ts'],
            // Vitest 4 counts by syntax tree, so its numbers are not comparable with Vitest 3's.
            // Measured on the upgrade: lines 88.04%, statements 87.34%, functions 87.14%, branches 81.61%.
            thresholds: {
                lines: 86,
                functions: 85,
                branches: 80,
                statements: 85,
            },
        },
    },
});
