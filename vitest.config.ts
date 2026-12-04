import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // The default forks pool fails to start workers on this Windows setup ("reading 'config'").
    pool: 'threads',
    include: ['tests/**/*.test.ts'],
  },
});
