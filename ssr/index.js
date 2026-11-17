/**
 * Phase 8 — SEO : fonction `ssr` (codebase Cloud Functions « ssr », europe-west1, Node 22).
 * Rend les pages du site via React Router ; Firebase Hosting y réécrit toutes les URL de pages
 * (les ressources statiques de web/build/client sont servies directement par Hosting).
 *
 * Le build serveur (ssr/build/server/index.js) est copié par `node scripts/build-ssr.mjs`
 * (lancé par `npm run build` et en predeploy). Il est importé paresseusement : l'analyse des
 * fonctions par la CLI Firebase ne charge pas l'application.
 */
import { onRequest } from "firebase-functions/v2/https";

let handlerPromise;
const getHandler = () =>
  (handlerPromise ??= Promise.all([import("./build/server/index.js"), import("./handler.js")]).then(([build, { createNodeHandler }]) =>
    createNodeHandler(build),
  ));

export const ssr = onRequest(
  {
    region: "europe-west1",
    memory: "512MiB",
    cpu: 1,
    concurrency: 80,
    timeoutSeconds: 30,
    minInstances: 0,
    maxInstances: 20,
    invoker: "public",
  },
  async (req, res) => {
    const handler = await getHandler();
    await handler(req, res);
  },
);
