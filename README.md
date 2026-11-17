# Plateforme de formation aux métiers de la finance

Site de formation en ligne : page de vente optimisée SEO, formations vidéo protégées, quiz corrigés côté serveur, **forum communautaire**, paiement (achat unitaire + abonnement « Accès total ») et tableau de bord d'administration.

| Couche | Technologie |
|---|---|
| Front | React 19 · React Router 7 (rendu serveur des pages marketing via la fonction `ssr`, espace membre rendu côté client) · Vite · Tailwind v4 |
| Back | Cloud Functions 2ᵉ gén. (TypeScript, europe-west1) · Firestore · Storage · Auth (MFA TOTP) · App Check |
| Paiement | Stripe Checkout, portail client, webhooks |
| Vidéo | HLS chiffré AES-128 sur Cloudflare R2 (bande passante gratuite), clé servie après contrôle d'accès, filigrane dynamique |

## Démarrer
```bash
npm install
```
```bash
npm run dev
```
Puis `npm run seed` dans un second terminal. Guide complet (local + production) : **[docs/SETUP.md](docs/SETUP.md)**.

## Structure
```
web/          Site React (routes marketing rendues côté serveur, /app espace membre, /forum, /admin)
functions/    Cloud Functions (paiement, vidéo, quiz, forum, admin, compte)
shared/       Contrats partagés : modèle de données, schémas d'API (zod), marque, catalogue éditorial
tests/        Tests des règles de sécurité Firestore & Storage
scripts/      Seed de l'émulateur, configuration Auth, promotion admin
```

## Sécurité (résumé)
- Règles Firestore/Storage en refus par défaut, testées automatiquement (`npm run test:rules`).
- Tout ce qui touche à l'argent, aux droits, au forum, aux clés vidéo et aux réponses de quiz passe par des Cloud Functions validées (zod), limitées en débit et auditées.
- Admin = rôle serveur + double authentification obligatoire.
- En-têtes HTTP stricts (CSP, HSTS, anti-iframe), App Check, secrets dans Secret Manager.
