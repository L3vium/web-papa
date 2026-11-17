import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Émulateur Functions (port surchargeable : VITE_EMULATOR_PORT_FUNCTIONS dans l'environnement du shell).
const FUNCTIONS_ORIGIN = `http://127.0.0.1:${process.env.VITE_EMULATOR_PORT_FUNCTIONS || 5001}`;

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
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
        target: FUNCTIONS_ORIGIN,
        // Conserver la query (?v=…) : la fonction vérifie que v correspond au jeton.
        rewrite: (path: string) => path.replace(/^\/api\/video-key/, "/demo-papa/europe-west1/videoKey"),
      },
      "/api/stripe-webhook": {
        target: FUNCTIONS_ORIGIN,
        rewrite: (path: string) => path.replace(/^\/api\/stripe-webhook/, "/demo-papa/europe-west1/stripeWebhook"),
      },
      // Phase 7 — MCP : serveur MCP + OAuth (MCP Inspector sur http://localhost:5173/api/mcp).
      ...Object.fromEntries(
        ["/api/mcp", "/.well-known/oauth-protected-resource", "/.well-known/oauth-authorization-server", "/oauth/"].map((p) => [
          p,
          { target: FUNCTIONS_ORIGIN, rewrite: (path: string) => `/demo-papa/europe-west1/mcp${path}` },
        ]),
      ),
    },
  },
  build: { sourcemap: false },
});
