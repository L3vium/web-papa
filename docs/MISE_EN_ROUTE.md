# Mise en route : ce que le propriétaire doit faire

Le code est prêt. Les actions ci-dessous demandent des comptes, des contrats ou des contenus que seul le propriétaire peut fournir.

## À lancer tout de suite (délais longs)
1. **Certificat Apple FairPlay** (FairPlay Streaming Deployment Package) : demande auprès d'Apple. Compter plusieurs semaines.
2. **Compte DRM DoveRunner** (ex-PallyCon) : essai gratuit, puis devis selon le volume. Enregistrer les identifiants FairPlay dans leur console.

## Projet Firebase / Google Cloud
1. Créer le projet (région UE) et remplacer `demo-papa` dans `.firebaserc`. Voir [SETUP.md](SETUP.md).
2. Secrets à créer avec `firebase functions:secrets:set …` :
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VIDEO_TOKEN_SECRET`, `R2_SECRET_ACCESS_KEY` ;
   - plus, si DRM : `DRM_DOVERUNNER_SITE_KEY` et `DRM_DOVERUNNER_ACCESS_KEY`.
3. `functions/.env` :
   - `PUBLIC_SITE_URL` = origine exacte du site, R2_*, `STRIPE_TAX_ENABLED` ;
   - DRM : `DRM_PROVIDER=doverunner`, `DRM_DOVERUNNER_SITE_ID`.
4. **Retranscription** :
   - `gcloud services enable speech.googleapis.com` ;
   - rôle `roles/speech.client` pour le compte de service des Functions ;
   - coût : environ 1 € par heure de vidéo.
5. **TTL Firestore** sur `expiresAt` pour `mcpClients`, `mcpAuthRequests`, `mcpCodes`, `mcpGrants`, `mcpTokens` (et `quizSessions`, optionnel).
6. **CORS du bucket Storage** (GET depuis l'origine du site) : nécessaire pour que les images apparaissent dans les PowerPoint exportés.
7. Déployer :
   ```bash
   npm run deploy
   ```
   Puis promouvoir son compte admin :
   ```bash
   npm run make-admin -- email@domaine.fr
   ```
   Activer ensuite la double authentification à la première connexion.

## Contenus à fournir
- `web/app/content/instructor.ts` : biographie, photo, références. Tant que `placeholder: true`, ni la bio ni le JSON-LD `Person` ne s'affichent.
- `web/app/content/social-proof.ts` : uniquement de vrais témoignages et chiffres (sinon les sections restent masquées).
- Page « À propos » (TODO dans le texte) et décision sur la garantie commerciale.
- Prix : `/admin/tarifs` (synchronisés avec Stripe).
- Vidéos : `/admin/videos`. La retranscription se lance seule ; on la relit ensuite dans l'onglet de la leçon en mode édition.

## Vérifications avant ouverture
- Enregistrer l'écran avec OBS sur Safari, Edge et Chrome, et constater l'écran noir là où il est annoncé (DRM actif).
- claude.ai :
  1. Réglages → Connecteurs → Ajouter un connecteur personnalisé, avec l'URL `${PUBLIC_SITE_URL}/api/mcp` ;
  2. autoriser en tant qu'admin ;
  3. déposer un PDF et vérifier qu'une formation en brouillon apparaît.
- Import d'un vrai `.pptx`, modification, export, réouverture dans PowerPoint.
- Search Console :
  - soumettre `/sitemap.xml` ;
  - vérifier les résultats enrichis (Rich Results Test) et les Core Web Vitals (PageSpeed Insights).

## Pistes hors périmètre (non développées)
- Préparation à la certification AMF (forte demande de recherche).
- Offre entreprise / licences d'équipe.
- Certification Qualiopi (financement OPCO).
