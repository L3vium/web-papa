# Plateforme de formation bancaire — risques, conformité, RSE

Site de formation en ligne pour un formateur unique, orienté secteur bancaire :
- page de vente et pages piliers optimisées SEO (rendu serveur) ;
- formations vidéo protégées, avec support de slides synchronisé et retranscription ;
- exercices notés côté serveur ;
- forum ;
- paiement (achat unitaire + abonnement « Accès total ») ;
- tableau de bord d'administration avec statistiques d'audience ;
- connecteur Claude (MCP) pour générer des cours en brouillon.

| Couche | Technologie |
|---|---|
| Front | React 19 · React Router 7 (pages marketing rendues côté serveur par la fonction `ssr`, espace membre côté client) · Vite · Tailwind v4 |
| Back | Cloud Functions 2ᵉ gén. (TypeScript, europe-west1) · Firestore · Storage · Cloud Tasks · Auth (MFA TOTP) · App Check |
| Paiement | Stripe Checkout, portail client, webhooks |
| Vidéo | HLS chiffré AES-128 (R2 ou Firebase Storage), multi-DRM DoveRunner optionnel (CMAF cbcs, Shaka Player), filigrane nominatif |
| IA | Retranscription Google Speech-to-Text v2 (Chirp, UE) · serveur MCP OAuth 2.1 pour Claude |

## Fonctionnalités

**Apprenant**
- Lecteur façon Udemy :
  - sommaire à gauche, scène centrale, onglets à droite (Retranscription · Slides · Ressources · Questions) ;
  - vitesses ×0,5 à ×3, chapitres, sous-titres, raccourcis clavier ;
  - reprise à un instant précis (`?t=`).
- Trois mises en page vidéo : vidéo seule, support + formateur en vignette, support + voix. Les slides suivent la vidéo ; l'apprenant peut les parcourir librement, puis cliquer sur « Revenir à la vidéo ».
- Supports interactifs : texte, images, graphiques, tableaux, accordéons, YouTube, tableur, champs de saisie, questions d'entraînement, animations par étapes.
- Exercices (8 types, dont tableur avec formules recalculées côté serveur), avec minuteur optionnel contrôlé par le serveur.
- Progression sobre :
  - anneaux par module, maîtrise par compétence ;
  - objectif hebdomadaire ;
  - parcours séquentiel ;
  - attestation vérifiable ;
  - avis vérifiés.

**Formateur / admin**
- Bouton « Mode édition » directement sur les pages :
  - textes, modules et leçons, supports, exercices ;
  - brouillons puis « Publier » ;
  - « Voir comme apprenant ».
- Éditeur de slides (déplacement/redimensionnement, magnétisme, annuler/rétablir), import et export PowerPoint, export PDF.
- Prompteur, enregistrement de la synchronisation et proposition automatique des repères à partir de la retranscription.
- Statistiques :
  - chiffre d'affaires, conversion, entonnoir par formation, questions les plus ratées ;
  - courbe d'attention et carte des revisionnages par vidéo, avec repères de slides.
- Connecteur Claude : depuis claude.ai, un PDF de cours devient une formation en brouillon (scripts, slides, QCM). Le formateur relit, puis publie.

## Démarrer
```bash
npm install
```
```bash
npm run dev
```
Puis `npm run seed` (et `npm run seed:stats` pour des statistiques simulées) dans un second terminal.

Pour des ports d'émulateurs différents (plusieurs projets en parallèle), voir les variables `VITE_EMULATOR_PORT_*` dans `web/app/lib/firebase.ts`.

Guides :
- [docs/SETUP.md](docs/SETUP.md) : local et production ;
- [docs/VIDEO_PIPELINE.md](docs/VIDEO_PIPELINE.md) : vidéo, retranscription, DRM ;
- [docs/MCP.md](docs/MCP.md) : connecteur Claude ;
- [docs/MISE_EN_ROUTE.md](docs/MISE_EN_ROUTE.md) : actions du propriétaire avant la mise en ligne.

## Tests
```bash
npm test
```
Ce script lance les règles Firestore/Storage dans l'émulateur, les tests unitaires des fonctions et les tests du site.

## Structure
```
web/          Site React (marketing SSR, /app espace membre, /forum, /admin, éditeur)
functions/    Cloud Functions (paiement, vidéo/DRM, retranscription, audience, quiz, forum, admin, MCP, brouillons)
ssr/          Codebase de la fonction de rendu serveur (généré par npm run build)
shared/       Contrats partagés : modèle de données, schéma des slides, API (zod), catalogue éditorial
tests/        Tests des règles de sécurité Firestore & Storage
scripts/      Seed de l'émulateur, statistiques simulées, configuration Auth, promotion admin
```

## Sécurité (résumé)
- Règles Firestore/Storage en refus par défaut, testées automatiquement.
- Tout ce qui touche à l'argent, aux droits, au forum, aux clés vidéo, aux réponses de quiz, aux statistiques et aux publications passe par des Cloud Functions validées (zod), limitées en débit et auditées.
- Admin = rôle serveur + double authentification obligatoire. Le connecteur Claude n'écrit que des brouillons.
- En-têtes HTTP stricts (CSP, HSTS, anti-iframe), App Check, secrets dans Secret Manager.
- Écran noir à l'enregistrement : seulement avec un DRM matériel (voir VIDEO_PIPELINE.md pour la couverture réelle par navigateur). Partout ailleurs, la protection repose sur le filigrane nominatif.
