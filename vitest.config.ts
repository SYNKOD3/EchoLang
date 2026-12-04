import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The on-disk module cache goes stale after edits on this Windows setup and every suite
    // then fails with "Cannot read properties of undefined (reading 'config')".
    fsModuleCache: false,
  },
});
