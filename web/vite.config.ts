import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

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
        target: "http://127.0.0.1:5001",
        rewrite: () => "/demo-papa/europe-west1/videoKey",
      },
      "/api/stripe-webhook": {
        target: "http://127.0.0.1:5001",
        rewrite: () => "/demo-papa/europe-west1/stripeWebhook",
      },
      // Phase 7 — MCP : serveur MCP + OAuth (MCP Inspector sur http://localhost:5173/api/mcp).
      ...Object.fromEntries(
        ["/api/mcp", "/.well-known/oauth-protected-resource", "/.well-known/oauth-authorization-server", "/oauth/"].map((p) => [
          p,
          { target: "http://127.0.0.1:5001", rewrite: (path: string) => `/demo-papa/europe-west1/mcp${path}` },
        ]),
      ),
    },
  },
  build: { sourcemap: false },
});
