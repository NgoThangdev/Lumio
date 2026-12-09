import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup-test-db.ts'],
    // Database-backed HTTP flows; the 5s default is too tight under parallel files.
    testTimeout: 20000,
  },
});
