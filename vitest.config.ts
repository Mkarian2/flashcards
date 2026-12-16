import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Avoid the ESM/CJS dual-package hazard with firebase compat used by rules-unit-testing.
    server: { deps: { inline: ['@firebase/rules-unit-testing'] } },
  },
});
