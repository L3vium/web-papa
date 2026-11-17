# Connecteur Claude (MCP)

Le connecteur permet au formateur d'utiliser **Claude sur claude.ai** pour transformer un support écrit (PDF de cours) en **brouillons** sur le site : plan modules / leçons, script oral par slide, slides, textes et QCM. Rien n'est jamais publié automatiquement : le formateur relit sur le site puis publie lui-même.

- Serveur MCP distant en HTTP « streamable », **sans état**, dans la Cloud Function `mcp` (europe-west1), SDK `@modelcontextprotocol/sdk` (licence MIT).
- Authentification **OAuth 2.1** : enregistrement dynamique (DCR), PKCE S256, consentement sur une page admin protégée par MFA.
- Code : `functions/src/mcp.ts` (endpoints + callables), `functions/src/lib/mcp/*` (OAuth, stockage, outils, garde-fous), `shared/src/mcp.ts`, pages `web/app/routes/admin/mcp*.tsx`.

---

## 1. Mise en service

### Paramètres (`functions/.env`)

| Paramètre | Défaut | Rôle |
|---|---|---|
| `PUBLIC_SITE_URL` | `http://localhost:5173` | URL publique du site **exacte** (schéma + domaine, sans slash final). Sert d'émetteur OAuth et d'URL de ressource : `${PUBLIC_SITE_URL}/api/mcp`. |
| `MCP_ALLOWED_REDIRECT_HOSTS` | `claude.ai,claude.com,localhost,127.0.0.1` | Hôtes autorisés pour les `redirect_uri`. https obligatoire, sauf boucle locale (`localhost`, `127.0.0.1`) en http, port libre. Retirez `localhost,127.0.0.1` en production si vous n'utilisez ni MCP Inspector ni Claude Code. |

> L'URL saisie dans Claude doit être **identique** au champ `resource` publié (`https://votre-domaine/api/mcp`). Si le site répond sur `www.` et sur le domaine nu, utilisez celui de `PUBLIC_SITE_URL`.

Aucun secret supplémentaire n'est nécessaire.

### Firebase Hosting

`firebase.json` réécrit vers la fonction `mcp` : `/api/mcp`, `/.well-known/oauth-protected-resource[/**]`, `/.well-known/oauth-authorization-server[/**]` et `/oauth/**` (avant la règle SPA).

### TTL Firestore (recommandé)

Activez une politique TTL sur le champ **`expiresAt`** des collections `mcpTokens`, `mcpCodes`, `mcpAuthRequests`, `mcpGrants` et `mcpClients` (console Firestore → TTL), comme pour `rateLimits`. Sans TTL, tout reste sûr (les dates sont vérifiées à chaque lecture) mais les documents expirés s'accumulent.

### Déploiement

```bash
npm run deploy
```

La fonction `mcp` est déployée avec les autres (`export * from "./mcp"` dans `functions/src/index.ts`).

---

## 2. Connecter claude.ai

1. Sur le site : **Administration → Connecteur Claude**, copiez l'URL du serveur (`https://votre-domaine/api/mcp`).
2. Dans claude.ai : **Paramètres → Connecteurs → Ajouter un connecteur personnalisé**, nom « Formations », collez l'URL. Ne remplissez pas les champs « OAuth Client ID / Secret » (enregistrement dynamique).
3. **Se connecter** : Claude ouvre `/oauth/authorize`, qui redirige vers `/admin/connecteur-mcp/autoriser`. Connectez-vous (compte admin + double authentification), vérifiez que l'adresse de retour est **claude.ai**, cliquez **Autoriser**.
4. Dans une conversation : activez le connecteur, joignez le PDF, choisissez le prompt **« Créer un cours depuis un document »** (`cours_depuis_document`) ou demandez-le en langage naturel.
5. Claude propose un plan et attend votre validation, puis crée les brouillons et donne les liens d'aperçu.
6. Relisez dans l'éditeur, enregistrez la vidéo si besoin, publiez.

Callback utilisé par Claude : `https://claude.ai/api/mcp/auth_callback` (et `https://claude.com/api/mcp/auth_callback`, déjà autorisé). Les requêtes de Claude proviennent de `160.79.104.0/21` (utile si un pare-feu est ajouté devant le site).

Claude Code fonctionne aussi : `claude mcp add --transport http formations https://votre-domaine/api/mcp` (redirection en boucle locale).

---

## 3. Tester en local avec MCP Inspector

1. `npm run dev` puis `npm run seed` (compte `admin@demo.local`, marqué `mfaExempt` en émulateur).
2. Le proxy Vite relaie `/api/mcp`, `/.well-known/oauth-*` et `/oauth/*` vers l'émulateur Functions : le serveur est donc sur **http://localhost:5173/api/mcp** (cohérent avec `PUBLIC_SITE_URL` de `functions/.env.local`).
3. `npx @modelcontextprotocol/inspector`, transport **Streamable HTTP**, URL `http://localhost:5173/api/mcp`, puis **Open Auth Settings → Quick OAuth Flow** (ou « Connect »).
4. Le navigateur arrive sur la page de consentement : connectez-vous avec le compte admin de démo, **Autoriser**.
5. Dans Inspector : **Tools → List Tools**, essayez `list_courses`, `get_deck_schema`, puis `create_course_draft` → `upsert_module` → `create_lesson_draft` (type `slides`) → `replace_slides` avec l'exemple de `get_deck_schema`. Vérifiez le résultat dans l'éditeur de formation et dans **Journal** (actions `mcp.*`).

Vérifications utiles : un appel sans jeton renvoie `401` + `WWW-Authenticate: Bearer resource_metadata="…"` ; révoquer la connexion depuis la page admin coupe l'accès immédiatement.

---

## 4. Modèle de sécurité

**Autorisation (OAuth 2.1)**

- `/oauth/register` (RFC 7591) : clients **publics** uniquement (`token_endpoint_auth_method: none`), `redirect_uris` contrôlées par la liste blanche, nom nettoyé, limité à 10 enregistrements / heure / IP et 100 / jour au total. Un client jamais autorisé expire après 30 jours.
- `/oauth/authorize` : client et `redirect_uri` vérifiés **avant** toute redirection (sinon page d'erreur locale) ; `response_type=code`, **PKCE S256 obligatoire**, `state` obligatoire, `resource` (RFC 8707) contrôlé. La demande est stockée 10 min puis l'utilisateur est envoyé sur la page de consentement.
- Consentement : page dans le layout admin → **admin + MFA TOTP** exigés côté client, et la callable `mcpApproveAuthorization` (App Check, rôle admin + MFA vérifiés serveur) émet un **code à usage unique** (stocké haché, 2 min). La page affiche le nom déclaré (non vérifié) et surtout l'**hôte de retour**.
- `/oauth/token` : code échangé une seule fois (rejeu ⇒ connexion révoquée), `client_id` et `redirect_uri` identiques à la demande, vérification PKCE en temps constant. Corps `application/x-www-form-urlencoded` (ou JSON).
- Jetons **opaques** aléatoires (256 bits), stockés uniquement en **SHA-256** (`mcpTokens/{hash}`) : accès **1 h**, rafraîchissement **30 jours** avec **rotation** à chaque usage. Réutilisation d'un refresh token déjà échangé ⇒ **révocation de toute la connexion** (au-delà d'une fenêtre de 30 s tolérant deux rafraîchissements simultanés du même client).
- `/oauth/revoke` (RFC 7009) révoque toute la connexion du jeton.
- Les jetons ne sont jamais journalisés ni acceptés en query string.

**À chaque requête MCP** : jeton présent, non expiré, connexion non révoquée, puis via l'Admin SDK (`getUser`) : compte actif, claim `admin`, non banni, MFA enrôlée (ou `mfaExempt` de dev), et sessions non révoquées depuis l'autorisation (`tokensValidAfterTime`). Un admin rétrogradé ou dont les sessions sont révoquées perd l'accès immédiatement (la connexion est révoquée).

**Outils**

- Entrées validées par zod (schémas publiés au client) ; limite de 60 appels / minute et 900 / heure par connexion (+ 40 images / heure) ; chaque appel journalisé (`auditLogs`, action `mcp.<outil>`, avec client et connexion).
- Écriture **uniquement** sur les formations au statut `draft` (fiche, modules) ou sur les leçons **non publiées** (contenu). Aucun outil ne modifie `status` / `published`, les prix, les utilisateurs ou les commandes.
- Images : type déterminé par les octets (PNG, JPEG, GIF, WebP, AVIF ; SVG refusé), 5 Mo max, téléchargement https protégé contre la SSRF (résolution DNS vérifiée à la connexion, réseaux internes / métadonnées refusés, 3 redirections max, 10 s).

**Données** : `mcpClients`, `mcpAuthRequests`, `mcpCodes`, `mcpGrants`, `mcpTokens` sont **serveur uniquement** (refus par défaut des règles, prouvé par `tests/rules/mcp.test.ts`). L'admin les consulte via `mcpListConnections` et révoque via `mcpRevokeConnection` / `mcpRevokeClient` (audités).

**CORS** : `Access-Control-Allow-Origin: *` (sans cookies) uniquement sur les métadonnées, `/oauth/register|token|revoke` et `/api/mcp` (authentifié par jeton Bearer), pour les clients navigateur comme MCP Inspector. `/oauth/authorize` est une navigation, sans CORS.

---

## 5. Outils et prompt

| Outil | Effet |
|---|---|
| `list_courses` | Formations (id, titre, statut, pôle, modifiable ou non). |
| `get_course` | Fiche + modules + leçons (type, layout, publication, deck, QCM, texte, vidéo, cues). |
| `create_course_draft` | Nouvelle formation `draft` (titre, sous-titre, description, pôle risques/conformite/rse, niveau, compétences). |
| `upsert_module` | Crée / renomme un module (formation `draft`). |
| `create_lesson_draft` | Leçon **non publiée** (type video/slides/quiz/text, layout, module, ordre). |
| `set_lesson_text` | Corps Markdown d'une leçon. |
| `get_deck_schema` | JSON Schema des slides **généré depuis `shared/src/deck.ts`** + charte (1920×1080, #0b1f3a / #0f9d75, ≤ 40 mots affichés, script dans `notes`, étapes). |
| `replace_slides` | Valide **chaque** slide avec `slideSchema` (erreurs détaillées slide › élément › champ, rien n'est écrit en cas d'erreur), écrit `decks/{leçon}` + `slides/s001…`, `hasDeck: true`. |
| `set_slide_notes` | Script oral par slide (position 1…n). |
| `add_exercise` | QCM choix unique / multiple → `quizzes` (sans réponses) + `quizAnswers` (corrigé + explications), `hasExercise` pour vidéo / slides. Mode remplacement ou ajout. |
| `upload_image` | Image base64 ou URL https → `deck-assets/{formation}/{leçon}/…`, renvoie le chemin à mettre dans `src`. |
| `get_transcript` | Retranscription de la vidéo de la leçon. |
| `get_preview_url` | `/app/formations/{formation}/{leçon}` + lien éditeur. |

Prompt **`cours_depuis_document`** (arguments facultatifs `formation`, `public`, `duree`) : lire le PDF, résumer, proposer un plan et **attendre la validation**, créer la structure, écrire un script oral par slide, construire des slides sobres avec étapes, écrire des QCM avec explications, puis rappeler au formateur de relire et de publier lui-même.

---

## 6. Limites connues

- Pas de `propose_cues` (synchronisation vidéo → slides) : à faire depuis le mode prompteur / la retranscription (phases 2 et 5).
- Le QCM utilise le modèle actuel (choix unique / multiple) ; les nouveaux types d'exercice de la phase 3 ne sont pas encore exposés.
- `replace_slides` remplace tout le support d'une leçon (pas d'édition slide par slide hors notes).
- Les écritures ne sont pas transactionnelles avec la vérification « brouillon » (fenêtre de quelques millisecondes si le formateur publie au même instant).
- Démarrage à froid : la fonction n'a pas d'instance minimale ; la première requête après une période d'inactivité peut prendre quelques secondes (Claude tolère 10 s pour la découverte).
