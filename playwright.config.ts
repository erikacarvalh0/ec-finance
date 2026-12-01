import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    retries: process.env.CI ? 2 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: 'http://127.0.0.1:3100',
        trace: 'retain-on-failure',
        ...devices['Desktop Chrome'],
    },
    webServer: {
        // CI tests a production build, as deployed (the dev server also races
        // when parallel tests compile pages for the first time).
        command: process.env.CI
            ? 'npm run build && npm run start -- --hostname 127.0.0.1 --port 3100'
            : 'npm run dev -- --hostname 127.0.0.1 --port 3100',
        url: 'http://127.0.0.1:3100/sign-in',
        reuseExistingServer: !process.env.CI,
        timeout: process.env.CI ? 600000 : 120000,
        env: {
            AUTH_SECRET: 'local-e2e-secret-not-for-production',
            AUTH_URL: 'http://127.0.0.1:3100',
            AUTH_GOOGLE_ID: 'e2e-placeholder',
            AUTH_GOOGLE_SECRET: 'e2e-placeholder',
            DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public',
            // `next start` only trusts the request host when told to (the dev server always does).
            AUTH_TRUST_HOST: 'true',
        },
    },
});
