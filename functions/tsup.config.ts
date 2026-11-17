import { defineConfig } from "tsup";

// Bundle unique : le code de ../shared est inliné (Cloud Functions ne déploie que ce dossier),
// les dépendances npm restent externes (installées par Cloud Build depuis package.json).
export default defineConfig({
  entry: { index: "src/index.ts" },
  outDir: "lib",
  format: ["cjs"],
  target: "node22",
  platform: "node",
  sourcemap: true,
  clean: true,
  noExternal: [/^@shared\//],
});
