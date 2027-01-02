import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    // above the 5 s default: room for a loaded CI node, never for a wrong answer
    testTimeout: 15_000,
    exclude: ['tests/**', 'layout/**', 'node_modules/**'], // tests/ and layout/ are Playwright's
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/test/**', 'src/**/*.test.*', 'src/vite-env.d.ts'],
    },
  },
  define: {
    __GIT_HASH__: JSON.stringify('abc1234'),
    __BUILD_TIME__: JSON.stringify('2025-01-15T10:30:00Z'),
  },
});
