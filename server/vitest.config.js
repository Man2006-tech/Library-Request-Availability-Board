import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 180000, // the first run downloads a MongoDB binary
    env: { JWT_SECRET: 'test-only-secret-not-used-anywhere-else-0123456789', NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173' }
  }
});
