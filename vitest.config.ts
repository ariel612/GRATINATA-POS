import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/core/utils.ts'],
      thresholds: { lines: 80, functions: 80, branches: 70 },
    },
  },
});
