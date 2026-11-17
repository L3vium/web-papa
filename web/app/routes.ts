import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
  // ── Ressources SEO (pré-rendues) ──
  route("sitemap.xml", "routes/sitemap.ts"),
  route("robots.txt", "routes/robots.ts"),

  // ── Site public (pré-rendu, SEO) ──
  layout("routes/marketing/layout.tsx", [
    index("routes/marketing/home.tsx"),
    route("formations", "routes/marketing/courses.tsx"),
    route("formations/:slug", "routes/marketing/course.tsx"),
    route("metiers", "routes/marketing/metiers.tsx"),
    route("metiers/:slug", "routes/marketing/metier.tsx"),
    route("tarifs", "routes/marketing/pricing.tsx"),
    route("faq", "routes/marketing/faq.tsx"),
    route("a-propos", "routes/marketing/about.tsx"),
    route("mentions-legales", "routes/marketing/legal-notice.tsx"),
    route("cgv", "routes/marketing/terms.tsx"),
    route("confidentialite", "routes/marketing/privacy.tsx"),
    route("cookies", "routes/marketing/cookies.tsx"),

    // ── Authentification ──
    route("connexion", "routes/auth/login.tsx"),
    route("inscription", "routes/auth/signup.tsx"),
    route("mot-de-passe-oublie", "routes/auth/forgot-password.tsx"),
    route("verifier-email", "routes/auth/verify-email.tsx"),
    route("compte-suspendu", "routes/auth/suspended.tsx"),

    // ── Forum (accès selon config/site.forumAccess) ──
    ...prefix("forum", [
      index("routes/forum/index.tsx"),
      route("c/:categoryId", "routes/forum/category.tsx"),
      route("t/:threadId", "routes/forum/thread.tsx"),
      route("nouveau", "routes/forum/new-thread.tsx"),
    ]),
  ]),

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

  // Phase 3 — exercices : vérification publique des attestations (non indexée, mise en page d'impression).
  route("attestation/:id", "routes/certificate.tsx"),

  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
