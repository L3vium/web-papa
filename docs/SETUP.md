# Mise en route & déploiement

Ce guide couvre (1) le développement local avec les émulateurs Firebase, puis (2) la mise en production pas à pas.
Le projet de production est `bank-risk-formation`. **Chaque push sur `main` est déployé automatiquement** par GitHub Actions (`.github/workflows/deploy.yml`) ; les étapes de configuration ci-dessous (comptes, secrets) restent manuelles.

---

## 1. Développement local

**Prérequis** : Node 22.12+, Java 17+ (émulateurs Firebase), Firebase CLI (`npm i -g firebase-tools`).

```bash
npm install
```

```bash
cp functions/.secret.local.example functions/.secret.local
```

```bash
npm run dev
```

`npm run dev` lance en parallèle : la compilation des Functions (watch), les émulateurs (Auth, Firestore, Functions, Storage, Hosting — UI sur http://localhost:4000) et le site sur **http://localhost:5173**.

Dans un second terminal, une fois les émulateurs démarrés :

```bash
npm run seed
```

Le seed crée le catalogue, les tarifs, les catégories du forum, quelques discussions et des comptes de démonstration (admin, modérateur, membre, gratuit — identifiants en tête de `scripts/seed.ts`, émulateur uniquement).
Les données de l'émulateur sont conservées dans `.emulator-data/` entre deux lancements.

### Tester le paiement en local (optionnel)
1. Créez un compte Stripe et récupérez la clé **test** `sk_test_…` → `functions/.secret.local` (`STRIPE_SECRET_KEY`).
2. Créez de vrais produits de test : `npm run seed -- --stripe` (refuse toute clé `sk_live_`).
3. Installez la [Stripe CLI](https://stripe.com/docs/stripe-cli) puis redirigez les webhooks :
   ```bash
   stripe listen --forward-to localhost:5173/api/stripe-webhook
   ```
   Copiez le `whsec_…` affiché dans `STRIPE_WEBHOOK_SECRET` (`functions/.secret.local`) et relancez `npm run dev`.
4. Payez avec la carte de test `4242 4242 4242 4242`, date future, CVC quelconque.

### Tests
```bash
npm run test:rules
```
```bash
npm -w functions run test
```
```bash
npm run typecheck
```

---

## 2. Mise en production

### 2.0 Mode actuel : gratuit (forfait Spark, aucun coût possible)
Le projet `bank-risk-formation` reste en forfait **Spark** : Google ne peut rien facturer. La production est donc un **site statique** :
- `npm run build:static` pré-rend toutes les pages publiques (accueil, catalogue, fiches formations, pages piliers, ressources, pages légales, sitemap) et produit un gabarit SPA pour le reste (/connexion, /app, /admin, forum) ;
- il génère `firebase.spark.json` (mêmes en-têtes et redirections que `firebase.json`, sans réécriture vers des fonctions) ;
- le CI déploie `--only hosting,firestore` à chaque push sur `main`.

Ce qui fonctionne : site public, inscription et connexion par e-mail, lecture Firestore côté navigateur.
Ce qui ne fonctionne pas sans Cloud Functions (forfait Blaze) : paiement Stripe, vidéos protégées, correction des exercices côté serveur, création automatique des documents `users/{uid}` à l'inscription, actions admin passant par des fonctions, connecteur MCP, Storage, MFA TOTP (Identity Platform).
Les pages publiques sont figées au moment du build (catalogue éditorial) : une modification de contenu apparaît au déploiement suivant.

### 2.0 bis Paiement Stripe (Blaze, coût visé : 0 €)
Le projet est passé en Blaze uniquement pour le paiement. Seules 4 fonctions sont déployées : `createCheckoutSession`, `createPortalSession`, `stripeWebhook`, `adminUpsertProduct` (quotas gratuits Cloud Functions : 2 M d'appels/mois). Stripe prélève sa commission sur chaque vente, rien d'autre.

1. Stripe (mode test d'abord) → Développeurs → Webhooks → ajouter un endpoint :
   `https://europe-west1-bank-risk-formation.cloudfunctions.net/stripeWebhook`, événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.*`, `invoice.paid`, `charge.refunded`.
2. Secrets (valeurs collées par vous, jamais versionnées) :
   `npx firebase-tools@15 functions:secrets:set STRIPE_SECRET_KEY --project bank-risk-formation` (clé `sk_test_…` puis `sk_live_…`)
   `npx firebase-tools@15 functions:secrets:set STRIPE_WEBHOOK_SECRET --project bank-risk-formation` (`whsec_…`)
3. Plus simple : `npm run stripe:setup` fait les étapes 2 et le déploiement. Ensuite, chaque push sur `main` redéploie les fonctions (bundle léger `functions-payments/`, ~50 Ko, pour rester sous les 0,5 Go gratuits d'Artifact Registry ; `--force` règle aussi le nettoyage automatique des anciennes images).
4. Créer les prix dans `/admin/tarifs` : le bouton « Acheter » apparaît alors sur la page de la formation.

Le reste de cette section décrit la mise en production complète (toutes les fonctions, SSR, Storage), non utilisée.

### 2.1 Projet Firebase
1. Créez un projet sur https://console.firebase.google.com, passez au **forfait Blaze** (obligatoire pour Cloud Functions/Stripe) et **créez une alerte budgétaire** (ex. 10 €/mois) dans Google Cloud Billing.
2. **Firestore** : créez la base en mode production, emplacement **`eur3`** (ou `europe-west1`) — définitif.
3. **Storage** : bucket par défaut en **`europe-west1`** (doit être compatible avec la région des Functions pour le déclencheur d'upload vidéo).
4. **Authentication** : activez *Email/Mot de passe* et *Google*. Passez à **Identity Platform** (gratuit jusqu'à 50 000 utilisateurs actifs/mois) puis lancez une fois :
   ```bash
   npm run configure-auth -- <id-du-projet>
   ```
   → MFA TOTP, politique de mot de passe (12+ caractères, majuscule, minuscule, chiffre, spécial), protection anti-énumération des emails.
   Ajoutez votre domaine dans *Authentication → Paramètres → Domaines autorisés*. Traduisez/personnalisez les modèles d'emails (*Authentication → Modèles*) en français.
5. **App Check** : *App Check → Apps → votre app Web → reCAPTCHA Enterprise*. Récupérez la clé de site, puis **appliquez (enforce)** App Check sur Firestore, Storage et Cloud Functions (les callables l'exigent déjà en production).
6. Remplacez `demo-papa` par l'ID de votre projet dans `.firebaserc`.
7. Copiez `web/.env.example` en `web/.env.production.local` et remplissez la configuration Web (*Paramètres du projet → Vos applications*) + `VITE_RECAPTCHA_ENTERPRISE_KEY`.
8. **TTL Firestore** (*Firestore → Durée de vie*) : ajoutez une règle TTL sur le champ `expiresAt` des collections `rateLimits` et `stripeEvents`.

### 2.2 Stripe (paiements)
1. Activez votre compte (identité, IBAN). Dans *Paramètres → Moyens de paiement* : cartes, Apple Pay, Google Pay, **Klarna** (paiement en 3/4 fois pour les achats uniques).
2. Optionnel : **Stripe Tax** (TVA automatique) → mettez `STRIPE_TAX_ENABLED=true` dans `functions/.env`.
3. *Paramètres → Portail client* : autorisez la résiliation, la mise à jour du moyen de paiement et l'accès aux factures.
4. *Développeurs → Webhooks* : ajoutez l'endpoint `https://VOTRE-DOMAINE/api/stripe-webhook` avec les évènements
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `charge.refunded`.
   Renseignez aussi l’URL de vos CGV (`https://VOTRE-DOMAINE/cgv`) dans *Paramètres → Public details* : elle est exigée par la case d’acceptation du Checkout.
5. Les produits et prix se créent ensuite depuis **/admin/tarifs** (synchronisés automatiquement avec Stripe). Identifiants : `sub-monthly`, `sub-yearly`, `course-{slug}`.

### 2.3 Cloudflare R2 (vidéos — quasi gratuit)
1. Créez un compte Cloudflare, activez R2 et créez un bucket (ex. `videos`, juridiction **UE** recommandée).
2. Connectez un **domaine personnalisé** au bucket (ex. `videos.votre-domaine.fr`) — nécessaire pour le cache CDN et la protection hotlink.
3. Politique **CORS** du bucket : autorisez `GET` depuis `https://votre-domaine.fr`.
4. *Sécurité → WAF* : règle bloquant les requêtes vers `videos.votre-domaine.fr` dont le *Referer* n'est pas votre domaine (protection hotlink).
5. Créez un **jeton API R2** (Object Read & Write, limité au bucket) et notez Account ID, Access Key ID, Secret.
6. Dans `firebase.json` (en-tête `Content-Security-Policy`), remplacez `videos.example.com` par votre domaine vidéo.

> Sans R2 configuré, le pipeline se rabat sur Firebase Storage (dossier `hls/`) : ça fonctionne, mais la bande passante y est facturée (~0,12 €/Go). Détails : [VIDEO_PIPELINE.md](VIDEO_PIPELINE.md).

### 2.4 Paramètres & secrets des Functions
`functions/.env` (non secret) : `PUBLIC_SITE_URL`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_PUBLIC_BASE_URL`, `STRIPE_TAX_ENABLED`.

Phase 5 — retranscription : `TRANSCRIBE_ENABLED` (défaut `true`), `SPEECH_LOCATION` (défaut `europe-west4`), `SPEECH_MODEL` (défaut `chirp_2`). Activer l'API Speech-to-Text et accorder `roles/speech.client` au compte de service des Functions : voir [VIDEO_PIPELINE.md](VIDEO_PIPELINE.md#retranscription-automatique-phase-5).

Secrets (Google Secret Manager) :
```bash
firebase functions:secrets:set STRIPE_SECRET_KEY
```
```bash
firebase functions:secrets:set STRIPE_WEBHOOK_SECRET
```
```bash
firebase functions:secrets:set R2_SECRET_ACCESS_KEY
```
```bash
firebase functions:secrets:set VIDEO_TOKEN_SECRET
```
(`VIDEO_TOKEN_SECRET` : une longue valeur aléatoire, ex. `openssl rand -hex 32`. `R2_SECRET_ACCESS_KEY` doit exister même sans R2 : mettez `none`.)

### 2.5 Déployer
Automatique : un push sur `main` lance `.github/workflows/deploy.yml` (build puis `firebase deploy`). Le workflow s'authentifie sans clé (Workload Identity Federation : pool `github`, compte de service `github-deployer@bank-risk-formation.iam.gserviceaccount.com`, accepté uniquement pour `L3vium/web-papa` sur `main`).

À la main, depuis votre poste :
```bash
npm test
```
```bash
npm run deploy
```
Puis créez votre compte sur le site, et donnez-vous le rôle admin :
```bash
npm run make-admin -- votre@email.fr
```
Reconnectez-vous, **activez la double authentification** dans *Mon compte → Sécurité* (obligatoire pour accéder à /admin), et branchez votre domaine dans *Hosting → Domaines personnalisés*.

### 2.5 bis Rendu serveur des pages marketing (fonction `ssr`)
Les pages publiques (accueil, formations, pages piliers, ressources…) sont rendues côté serveur par la fonction **`ssr`**
(second codebase Cloud Functions, dossier `ssr/`, région `europe-west1`, Node 22). Firebase Hosting sert les fichiers
statiques de `web/build/client` et réécrit toutes les autres URL vers cette fonction (`firebase.json` → `rewrites`).
`/app`, `/admin`, `/forum` et les pages de connexion restent rendus côté client.

- **Build** : `npm run build` compile le site puis exécute `scripts/build-ssr.mjs`, qui copie le build serveur dans
  `ssr/build/` et régénère `ssr/package.json` (dépendances exactes du build). Ne modifiez pas ce fichier à la main.
- **Déploiement** : `npm run deploy` déploie Hosting et les deux codebases. Pour ne redéployer que le rendu serveur :
  ```bash
  npm run build
  ```
  ```bash
  firebase deploy --only functions:ssr,hosting
  ```
- **Données** : la fonction lit Firestore avec le SDK Admin (compte de service par défaut) : `courses` (statut, titres,
  notes), `products` (prix), `courseMarketing/{slug}` et `pages/{pageId}` (textes éditables). Si Firestore ne répond pas,
  les pages retombent sur le catalogue `shared/src/catalog.ts`.
- **Cache** : pages marketing `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` (CDN Hosting) ;
  zones privées `no-store` + `X-Robots-Tag: noindex`. Une modification dans l'admin apparaît en ligne en 5 minutes au plus.
- **Anciennes URL** : les pages « métiers » et les formations retirées sont redirigées en 301 (`firebase.json` → `redirects`).
  Passez les anciennes formations au statut **Archivée** dans `/admin/formations` pour qu'elles disparaissent des listes.
- **Vérifier en local sans émulateur** :
  ```bash
  npm run build
  ```
  ```bash
  npm run serve:ssr
  ```
  puis ouvrez http://localhost:4317 (catalogue de repli). Pour que le rendu serveur lise l'émulateur Firestore pendant
  `npm run dev`, définissez `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` avant de lancer le site (`SSR_FIRESTORE=off` force le repli).
- **Contrôles SEO après mise en ligne** : test des résultats enrichis (Google), PageSpeed Insights, envoi de
  `https://VOTRE-DOMAINE/sitemap.xml` dans la Search Console.

### 2.6 Renommer la marque
Tout part de `shared/src/brand.ts` (nom, domaine, email). Pensez aussi à `web/public/site.webmanifest`, à l'image Open Graph `web/public/og-default.png` (1200×630) et à `PUBLIC_SITE_URL`.

---

## 3. Coûts indicatifs (faible trafic)
| Service | Coût |
|---|---|
| Firebase Hosting, Auth (< 50 k MAU), Firestore, Functions | quotas gratuits ≈ 0 € |
| Cloudflare R2 (≈ 15 Go, bande passante illimitée gratuite) | ≈ 0–0,10 €/mois |
| Encodage vidéo (Cloud Functions, 4 vCPU) | quelques centimes par heure de vidéo |
| Stripe | 1,5 % + 0,25 € par paiement carte UE (Klarna : plus élevé) |
