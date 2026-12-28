import { defineConfig } from '@playwright/test';

// Solo il test di fumo dell'app Electron: i test unitari li esegue vitest.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.mjs',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
});
