import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

/** Build statique (forfait gratuit, voir react-router.config.ts) : aucun loader serveur hors pages pré-rendues. */
const STATIC_SITE = process.env.STATIC_SITE === "1";

/** Fils du forum : URL dynamiques, jamais pré-rendues. */
const FORUM_DYNAMIC = [
  route("c/:categoryId", "routes/forum/category.tsx"),
  route("t/:threadId", "routes/forum/thread.tsx"),
];

export default [
  // ── Ressources SEO (pré-rendues) ──
  route("sitemap.xml", "routes/sitemap.ts"),
  route("robots.txt", "routes/robots.ts"),

  // ── Site public (pré-rendu, SEO) ──
  layout("routes/marketing/layout.tsx", [
    index("routes/marketing/home.tsx"),
    route("formations", "routes/marketing/courses.tsx"),
    route("formations/:slug", "routes/marketing/course.tsx"),
    // Phase 8 — SEO : pages piliers (silos) + ressources (longue traîne). Les pages « métiers » sont retirées
    // (redirections 301 dans firebase.json).
    route("risques-bancaires", "routes/marketing/pillar.tsx", { id: "pillar-risques" }),
    route("conformite-bancaire", "routes/marketing/pillar.tsx", { id: "pillar-conformite" }),
    route("rse-finance-durable", "routes/marketing/pillar.tsx", { id: "pillar-rse" }),
    route("ressources", "routes/marketing/resources.tsx"),
    route("ressources/glossaire", "routes/marketing/glossary.tsx"),
    route("ressources/:slug", "routes/marketing/article.tsx"),
    route("tarifs", "routes/marketing/pricing.tsx"),
    route("faq", "routes/marketing/faq.tsx"),
    route("a-propos", "routes/marketing/about.tsx"),
    route("mentions-legales", "routes/marketing/legal-notice.tsx"),
    route("cgv", "routes/marketing/terms.tsx"),
    route("confidentialite", "routes/marketing/privacy.tsx"),
    route("cookies", "routes/marketing/cookies.tsx"),

    // Phase 8 — SEO : authentification et forum restent rendus côté client (gabarit client-only, non réindenté).
    layout("routes/client-only.tsx", { id: "client-only-public" }, [
    // ── Authentification ──
    route("connexion", "routes/auth/login.tsx"),
    route("inscription", "routes/auth/signup.tsx"),
    route("mot-de-passe-oublie", "routes/auth/forgot-password.tsx"),
    route("verifier-email", "routes/auth/verify-email.tsx"),
    route("compte-suspendu", "routes/auth/suspended.tsx"),

    // ── Forum (accès selon config/site.forumAccess) ──
    ...prefix("forum", [
      index("routes/forum/index.tsx"),
      ...(STATIC_SITE ? [] : FORUM_DYNAMIC),
      route("nouveau", "routes/forum/new-thread.tsx"),
    ]),
    ]), // Phase 8 — SEO : fin du gabarit client-only-public
  ]),

  // Phase 8 — SEO : espace membre et administration rendus côté client uniquement (gabarit client-only, non réindenté).
  layout("routes/client-only.tsx", { id: "client-only-private" }, [
  // ── Espace membre (SPA, connexion requise) ──
  layout("routes/app/layout.tsx", [
    ...prefix("app", [
      index("routes/app/dashboard.tsx"),
      route("formations/:courseId", "routes/app/course.tsx"),
      route("formations/:courseId/:lessonId", "routes/app/lesson.tsx"),
      route("commande/:productId", "routes/app/checkout.tsx"),
      route("paiement/succes", "routes/app/checkout-success.tsx"),
      route("compte", "routes/app/account.tsx"),
      route("notifications", "routes/app/notifications.tsx"),
    ]),
  ]),

  // ── Administration (admin + MFA) ──
  layout("routes/admin/layout.tsx", [
    ...prefix("admin", [
      index("routes/admin/overview.tsx"),
      route("formations", "routes/admin/courses.tsx"),
      route("formations/:courseId", "routes/admin/course-editor.tsx"),
      route("videos", "routes/admin/videos.tsx"),
      route("tarifs", "routes/admin/products.tsx"),
      route("utilisateurs", "routes/admin/users.tsx"),
      route("utilisateurs/:uid", "routes/admin/user.tsx"),
      route("forum", "routes/admin/forum.tsx"),
      route("reglages", "routes/admin/settings.tsx"),
      route("journal", "routes/admin/audit.tsx"),
      // Phase 4 — statistiques
      route("statistiques", "routes/admin/analytics/index.tsx"),
      route("statistiques/:courseId/:lessonId", "routes/admin/analytics/video.tsx"),
      // Phase 7 — MCP
      route("connecteur-mcp", "routes/admin/mcp.tsx"),
      route("connecteur-mcp/autoriser", "routes/admin/mcp-authorize.tsx"),
    ]),
  ]),
  ]), // Phase 8 — SEO : fin du gabarit client-only-private

  // Build statique : les fils du forum ont leur propre instance du gabarit public, sans loader.
  ...(STATIC_SITE
    ? [
        layout("routes/marketing/layout.static.tsx", [
          layout("routes/client-only.tsx", { id: "client-only-forum-static" }, [...prefix("forum", FORUM_DYNAMIC)]),
        ]),
      ]
    : []),

  // Phase 3 — exercices : vérification publique des attestations (non indexée, mise en page d'impression).
  route("attestation/:id", "routes/certificate.tsx"),

  // Build statique (forfait gratuit) : variante sans loader, voir react-router.config.ts.
  route("*", process.env.STATIC_SITE === "1" ? "routes/not-found.static.tsx" : "routes/not-found.tsx"),
] satisfies RouteConfig;
