import { defineConfig } from "vitest/config";

// Lancé via `npm run test:rules` (firebase emulators:exec démarre Firestore + Storage).
export default defineConfig({
  test: {
    include: ["rules/**/*.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
