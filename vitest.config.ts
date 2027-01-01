import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const url = new URL(process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgresql://pharmacy:pharmacy_local@localhost:54329/pharmacy');
// Tests erase their database, so they only ever use one whose name ends in _test.
if (!url.pathname.endsWith('_test')) url.pathname += '_test';

export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    env: { NODE_ENV: 'test', DATABASE_URL: url.toString(), LOCAL_STORAGE_DIR: './storage/test', STORAGE_DRIVER: 'local', TRUST_PROXY: '0', SMTP_URL: '' },
    testTimeout: 15_000,
  },
});
