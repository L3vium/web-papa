# Pipeline vidéo : upload, encodage HLS chiffré, lecture protégée

Ce document décrit le fonctionnement de bout en bout et la configuration requise.
Code : `functions/src/video.ts`, `functions/src/lib/{transcode,hls,videoStore,playbackToken}.ts`.

## Vue d'ensemble

```
/admin/videos
  │ 1. adminCreateVideo({title})            → videos/{id} {status:"awaiting_upload"} + chemin d'upload
  │ 2. upload résumable (SDK client)        → Storage uploads/raw/{id}/source   (règle : admin + MFA, video/*, < 5 Go)
  ▼
onRawVideoUploaded (onObjectFinalized)      → status "uploaded" → file de tâches transcodeVideo
  ▼
transcodeVideo (onTaskDispatched, 4 vCPU / 8 Gio / 30 min, 2 essais, 2 en parallèle)
  │ téléchargement dans /tmp → analyse `ffmpeg -i` (durée, hauteur, fps, audio)
  │ clé AES-128 aléatoire (16 octets) + IV aléatoire → -hls_key_info_file
  │ UNE passe ffmpeg : split/scale → 480p (~700 kb/s) + 720p (~1500 kb/s) [+ 1080p (~3000 kb/s) si source ≥ 1080]
  │ H.264 main veryfast, GOP = 6 s aligné sur les segments, AAC 96–128 kb/s, HLS VOD segments TS de 6 s
  │ progression (time=) → videos/{id}.progress (0–90 % encodage, 90–99 % envoi)
  │ envoi → R2 `videos/{id}/…` OU repli Firebase Storage `hls/{id}/…`
  │ videoKeys/{id} {keyB64} (collection serveur uniquement)
  ▼ status "ready", durationSec, renditions, hlsPrefix, storage ; suppression du brut
/admin : associer la vidéo à une leçon (lessons/{l}.videoId)

Lecture (/app/formations/:courseId/:lessonId)
  getPlayback({courseId, lessonId, deviceId})
    → leçon publiée de type vidéo, droit d'accès (achat / abonnement / aperçu gratuit / admin)
    → registre d'appareils playbackSessions/{uid} (max LIMITS.maxConcurrentDevices actifs sur 2 h)
    → jeton HMAC-SHA256 {uid, videoId, deviceId, exp = +10 min}
    ← {masterUrl, token, expiresAt, watermark: "email · uid8"}
  hls.js charge masterUrl ; pour la clé : GET /api/video-key?v={videoId} + Authorization: Bearer {token}
  videoKey : signature + expiration + v == videoId du jeton + appareil toujours enregistré
             + compte non banni (cache 60 s) + limite LIMITS.videoKeysPerHour/h → 16 octets
```

Codes de réponse de `/api/video-key` (volontairement sans détail) : `200` clé, `401` jeton absent/invalide/expiré,
`403` vidéo différente, appareil révoqué ou compte suspendu, `404` clé inexistante, `429` trop de requêtes.

## Stockage : R2 (production) ou repli Firebase Storage

| Paramètre (functions/.env) | Secret | Rôle |
|---|---|---|
| `R2_ACCOUNT_ID` | | identifiant de compte Cloudflare (endpoint `https://{id}.r2.cloudflarestorage.com`) |
| `R2_ACCESS_KEY_ID` | | clé d'API R2 (jeton « Object Read & Write » limité au bucket) |
| `R2_SECRET_ACCESS_KEY` | **oui** | `firebase functions:secrets:set R2_SECRET_ACCESS_KEY` |
| `R2_BUCKET` | | nom du bucket (défaut `videos`) |
| `R2_PUBLIC_BASE_URL` | | URL publique du bucket, idéalement un domaine personnalisé (`https://videos.mondomaine.fr`) |

- **Les 4 valeurs renseignées** → R2. Playlists avec URI relatives ; `.m3u8` en `application/vnd.apple.mpegurl`
  (cache 5 min), `.ts` en `video/mp2t` avec `Cache-Control: public, max-age=31536000, immutable`.
- **Sinon** → repli Firebase Storage sous `hls/{videoId}/` (règle `storage.rules` : lecture publique ; les segments
  sont chiffrés, donc inutilisables sans la clé). Les URL Firebase encodant le chemin (`%2F`), chaque playlist est
  réécrite avec des URL absolues (`…/v0/b/{bucket}/o/{chemin encodé}?alt=media`, hôte de l'émulateur en local).
  Le repli convient au développement et aux petits volumes ; en production la bande passante Storage est facturée.
- `videos/{id}.hlsPrefix` (`videos/…` = R2, `hls/…` = Firebase) permet de reconstruire l'URL du master sans secret.
- Le secret `R2_SECRET_ACCESS_KEY` est déclaré par `transcodeVideo` et `adminDeleteVideo` : **il doit exister dans
  Secret Manager pour le déploiement**, même si R2 n'est pas utilisé (mettre une valeur vide ou `none` dans ce cas →
  repli Firebase Storage).

### Configuration Cloudflare R2
1. Créer le bucket (juridiction **EU** conseillée pour le RGPD), puis un jeton d'API R2 limité à ce bucket.
2. Connecter un **domaine personnalisé** au bucket (Settings → Public access → Custom domain). Éviter `r2.dev`
   (débit limité, pas de cache, pas de règles WAF).
3. **CORS du bucket** (le lecteur lit les playlists/segments en XHR) :
   ```json
   [{ "AllowedOrigins": ["https://mondomaine.fr"], "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
   ```
   Ajouter `http://localhost:5173` pour tester le front local contre R2.
4. **Protection hotlink** : règle WAF Cloudflare sur le domaine vidéo bloquant les requêtes dont le `Referer` n'est
   pas votre site (laisser passer les Referer vides pour Safari/iOS natif).
5. Ajouter le domaine vidéo à la CSP (`media-src` et `connect-src`) dans `firebase.json`.

## Exigences de déploiement

- **Région du bucket par défaut** : le trigger `onRawVideoUploaded` (Eventarc) doit être dans une région compatible
  avec l'emplacement du bucket. Créez le bucket Storage par défaut en **`europe-west1`** (ou multi-région `EU`) — un
  bucket `us-central1` empêche le déploiement du trigger en `europe-west1`.
- **Cloud Tasks** : la file `transcodeVideo` est créée au déploiement. Le compte de service des Functions doit pouvoir
  mettre des tâches en file (`roles/cloudtasks.enqueuer`) et invoquer la fonction (`roles/run.invoker`) — attribués
  automatiquement dans la plupart des projets ; sinon, voir la doc « Enqueue functions with Cloud Tasks ».
- **ffmpeg** : fourni par le paquet npm `ffmpeg-static` (dépendance externe du bundle tsup, binaire Linux x64
  téléchargé par son script `install` pendant le `npm install` de Cloud Build). Le binaire est rendu exécutable au
  premier appel. `FFMPEG_PATH` permet de forcer un autre binaire.
- **Mémoire** : `/tmp` est en RAM sur Cloud Functions. Avec 8 Gio, garder des sources ≤ ~2,5 Go (une leçon de 45 min
  en 1080p fait généralement < 2 Go). Au-delà : passer `memory` à `16GiB` dans `transcodeVideo`.
- **Durée** : 30 min maximum par tentative. Un encodage `veryfast` sur 4 vCPU traite environ 3 à 6 min de vidéo
  1080p par minute ; recommander des leçons ≤ 45 min.
- **TTL Firestore** conseillées : `rateLimits.expiresAt`, `stripeEvents.expiresAt`.

## Secrets et paramètres

| Nom | Où | Notes |
|---|---|---|
| `VIDEO_TOKEN_SECRET` | Secret Manager | 64 caractères aléatoires (`openssl rand -hex 32`). Le changer invalide les jetons en cours (10 min). |
| `PUBLIC_SITE_URL` | functions/.env | origine du site : URI de clé dans les playlists (**figée à l'encodage**), CORS de `/api/video-key`. En local : `functions/.env.local` → `http://localhost:5173` (proxy Vite vers l'émulateur). |

> Changer de domaine (`PUBLIC_SITE_URL`) impose de ré-encoder les vidéos (l'URI de clé est écrite dans les playlists).

## Développement local

1. `functions/.secret.local` (ignoré par git) : `VIDEO_TOKEN_SECRET`, `STRIPE_*` fictifs, `R2_SECRET_ACCESS_KEY=none`
   (une valeur vide ferait chercher le secret dans Secret Manager).
2. `npm run dev` (ou `firebase emulators:start --only auth,firestore,functions,storage --project demo-papa`), puis
   `npm run seed`.
3. Dans `/admin/videos`, créer une vidéo et déposer un MP4 court : l'émulateur exécute la file de tâches localement
   (ffmpeg-static pour Windows/macOS/Linux) et publie dans l'émulateur Storage sous `hls/{id}/`.
4. Vidéo de test sans fichier : `node -e "console.log(require('ffmpeg-static'))"` donne le chemin du binaire, puis
   `ffmpeg -f lavfi -i testsrc=size=1280x720:rate=30 -f lavfi -i sine=frequency=440 -t 20 -pix_fmt yuv420p -c:v libx264 -c:a aac test.mp4`.

## Limites (honnêteté)

Sans DRM (Widevine/FairPlay), un utilisateur déterminé peut enregistrer son écran ou capturer la clé depuis son
navigateur. Le dispositif rend l'extraction difficile (clé par vidéo, jetons de 10 min liés à l'appareil, limite
d'appareils et de débit, suspension immédiate des comptes bannis) et **chaque fuite est traçable** grâce au filigrane
dynamique. Les lecteurs HLS natifs (Safari iOS sans hls.js) ne peuvent pas envoyer l'en-tête `Authorization` :
le front doit utiliser hls.js (ManagedMediaSource, iOS ≥ 17.1).
