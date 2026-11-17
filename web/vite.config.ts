import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

/**
 * Phase 8 — SEO : le SDK client Firebase ne doit JAMAIS être évalué côté serveur (rendu SSR).
 * Dans l'environnement SSR, chaque import `firebase/*` est remplacé par un module factice qui exporte
 * les mêmes noms ; toute utilisation (appel ou instanciation) lève une erreur explicite. Les pages rendues
 * côté serveur n'appellent Firebase que dans des effets (useEffect) ou des gestionnaires d'événements.
 * Le loader des marketing utilise firebase-admin (fichiers *.server.ts), non concerné.
 */
function firebaseClientStubForSsr(): Plugin {
  const PREFIX = "\0firebase-client-stub:";
  const CLIENT_SDK = /^firebase\/(app|app-check|auth|firestore|functions|storage|analytics|performance|remote-config|messaging|database)(\/.*)?$/;
  return {
    name: "firebase-client-stub-ssr",
    enforce: "pre",
    resolveId(id, _importer, options) {
      const isSsr = options?.ssr ?? this.environment?.config.consumer === "server";
      if (isSsr && CLIENT_SDK.test(id)) return PREFIX + id;
      return null;
    },
    async load(id) {
      if (!id.startsWith(PREFIX)) return null;
      const source = id.slice(PREFIX.length);
      // Les noms exportés sont lus dans le vrai module au moment du build (jamais à l'exécution du serveur).
      const real = (await import(source)) as Record<string, unknown>;
      const names = Object.keys(real).filter((n) => n !== "default" && /^[A-Za-z_$][\w$]*$/.test(n));
      return [
        `const fail = (name) => { throw new Error("SDK client Firebase indisponible côté serveur : " + name + " (${source})"); };`,
        `const stub = (name) => { function s() { fail(name); } return s; };`,
        ...names.map((n) => `export const ${n} = stub(${JSON.stringify(n)});`),
        "export default {};",
      ].join("\n");
    },
  };
}

export default defineConfig({
  plugins: [firebaseClientStubForSsr(), tailwindcss(), reactRouter()],
  resolve: {
    alias: {
      "@shared": fileURLToPath(new URL("../shared/src", import.meta.url)),
      "~": fileURLToPath(new URL("./app", import.meta.url)),
    },
  },
  server: {
    fs: { allow: [".."] },
    // En dev, reproduit les rewrites Firebase Hosting vers l'émulateur Functions.
    proxy: {
      "/api/video-key": {
        target: "http://127.0.0.1:5001",
        rewrite: () => "/demo-papa/europe-west1/videoKey",
      },
      "/api/stripe-webhook": {
        target: "http://127.0.0.1:5001",
        rewrite: () => "/demo-papa/europe-west1/stripeWebhook",
      },
    },
  },
  build: { sourcemap: false },
});
