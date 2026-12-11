# Règles de travail (Claude)

## Git et déploiement
- Remote : `git@github.com:L3vium/web-papa.git`.
- **Chaque feature** est committée puis poussée sur la branche **`dev`**, une par une, dès qu'elle est terminée et vérifiée (typecheck, tests concernés).
- **À la fin de chaque prompt**, `dev` est fusionnée dans **`main`** et `main` est poussée.
- Un push sur `main` déclenche le déploiement automatique sur Firebase, projet **`bank-risk-formation`** (« bank risk formation »), via `.github/workflows/deploy.yml`. Authentification sans clé : Workload Identity Federation, limitée au dépôt `L3vium/web-papa` et à la branche `main`.
- Après le push sur `main`, suivre le run GitHub Actions jusqu'au bout, vérifier le site en ligne, puis **donner le lien** à l'utilisateur : https://bank-risk-formation.web.app
- Ne jamais pousser de secret. La configuration Web Firebase (`web/.env.production`) et les variables non secrètes des Functions (`functions/.env.bank-risk-formation`) sont publiques et versionnées ; les secrets vivent dans Secret Manager (`firebase functions:secrets:set …`).

## Projet Firebase
- ID : `bank-risk-formation` (`.firebaserc`). Région des Functions : `europe-west1`. Firestore : `eur3`.
- **Forfait Blaze (paiement à l'usage) depuis le 2026-12-10, mais le site doit rester à coût zéro** : rester dans les quotas gratuits. Ne jamais ajouter de service payant (Storage, Identity Platform/MFA, SSR, instances minimales, Speech, DRM, R2…) sans que l'utilisateur le demande.
- La production reste un **site statique** : `npm run build:static` pré-rend les pages publiques et génère `firebase.spark.json` ; le CI déploie `--only hosting,firestore`. Vidéos sur YouTube, pas de MFA, pas de Storage.
- **Seules fonctions déployées : le paiement Stripe** (`createCheckoutSession`, `createPortalSession`, `stripeWebhook`, `adminUpsertProduct`), dans un bundle léger séparé (`functions/src/entry-payments.ts` → `functions-payments/` via `scripts/build-payments.mjs`, codebase « payments » de `firebase.spark.json`). Le CI les déploie automatiquement à chaque push sur `main` si les secrets existent (sinon avertissement, pas d'échec). Déploiement manuel : `npm run deploy:payments`. App Check non exigé (`APP_CHECK_ENFORCE=false`, pas de clé reCAPTCHA).
- Secrets `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` : saisis par l'utilisateur (`npm run stripe:setup`), jamais par Claude. Stripe en **mode réel (live)**, compte Levium ; webhook « tier-one-functions » (live) → `https://europe-west1-bank-risk-formation.cloudfunctions.net/stripeWebhook`, API 2026-10-28.endive. Prix : catalogue (`priceEur`) par défaut, produit et prix Stripe créés au premier achat ; modifiables dans `/admin/tarifs`. Les paramètres de `functions/src/lib/params.ts` sont `/* @__PURE__ */` : ne pas l'enlever (sinon le bundle paiement déclare tous les secrets et le déploiement échoue).
- Le mode SSR (`npm run build`, fonction `ssr`) et les autres fonctions restent dans le code mais ne sont pas déployés.
- Compte administrateur : `baptiste.vuliem@outlook.com` (claims `admin` et `mfaExempt` : pas de MFA, Identity Platform n'est pas activé). Mot de passe défini par l'utilisateur via « Mot de passe oublié ».

## Design et administration
- Marque : **Tier One** (`shared/src/brand.ts`, source unique). URL canonique = https://bank-risk-formation.web.app tant qu'aucun domaine n'est acheté.
- Site sombre et minimaliste « façon Fireship » : police Outfit, titres en capitales très gras, cartes de formation en couleurs pastel sobres avec une icône (`components/courses/CourseArt.tsx`), boutons pilules sable doré, pas d’ombres décalées « cartoon ». Le moins de texte possible ; le SEO passe par les balises meta, le JSON-LD (Course, ItemList, Breadcrumb), le sitemap et le HTML pré-rendu (titres et listes de leçons).
- Peu de pages (accueil, /formations, /formations/:slug, connexion, pages légales). Ne pas réintroduire de pages marketing verbeuses.
- Pas de tableau de bord admin pour le contenu : l'admin édite directement sur les pages publiques via la barre flottante (« Mode édition », « Voir comme apprenant / visiteur »). Écritures directes dans Firestore (`VITE_EDIT_DIRECT=true`).
- Vidéos : liens YouTube (champ `youtubeId` du contenu de la leçon). Images des supports : stockées dans Firestore (`decks/{l}/assets`), pas dans Storage.

## Leçons
Voir [tasks/lessons.md](tasks/lessons.md).
