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
  └─ (Phase 5) audio FLAC → transcription-audio/{id}.flac → file transcribeVideo (voir « Retranscription automatique »)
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

## Retranscription automatique (Phase 5)

Code : `functions/src/transcribe.ts`, `functions/src/lib/{speech,speechSegments}.ts`, `shared/src/transcript.ts`
(`proposeCues`), UI `web/app/components/admin/TranscriptEditor.tsx` (bouton « Retranscription » dans `/admin/videos`).

```
transcodeVideo (après l'encodage HLS, avant la suppression de la source)
  │ ffmpeg : 1re piste audio → FLAC mono 16 kHz s16 (~1,7 Mo/min) → Storage transcription-audio/{id}.flac
  │ (règle storage : aucun accès client) ; un échec ici n'interrompt jamais l'encodage
  ▼ vidéo « ready » → transcripts/{id}.job = pending → file de tâches transcribeVideo
transcribeVideo (onTaskDispatched, 1 Gio, 30 min, 4 essais, 4 en parallèle)
  │ Speech-to-Text v2 BatchRecognize : modèle SPEECH_MODEL, région SPEECH_LOCATION, fr-FR, ponctuation auto,
  │ horodatage par mot, entrée gs://, réponse inline ; nom de l'opération mémorisé dans transcripts/{id}.job
  │ suivi de l'opération (5 → 30 s) jusqu'à ~28 min ; au-delà la tâche est réessayée et REPREND l'opération
  │ mots → segments lisibles (fin de phrase, ≤ 12 s, ≤ 140 caractères, coupure après virgule, jamais dans un mot)
  ▼ transcripts/{id} : status "ready", segments, engine ; suppression du FLAC
```

**Règles d'écriture de `transcripts/{videoId}`**
- `edited: true` (correction humaine via l'éditeur ou un import .vtt/.srt) : la version n'est **jamais écrasée**.
  Un nouveau résultat automatique est rangé dans `autoSegments` ; l'admin peut le charger dans l'éditeur ou l'ignorer.
- Tant qu'une version utilisable existe (corrigée, ou automatique prête), `status` reste `ready` : l'avancement est
  suivi dans `job` et une erreur ultérieure dans `autoError`. Sinon `status` passe `pending → processing → ready | error`
  avec un message `error` en français.
- Désactivée (`TRANSCRIBE_ENABLED=false`) ou dans l'émulateur : la tâche passe le statut en `error` avec un message
  explicite (importer des sous-titres) ; le FLAC est conservé pour une relance ultérieure.

**Relance (`adminTranscribeVideo`)** : la source vidéo étant supprimée après l'encodage, l'audio ne peut pas être
ré-extrait. Le FLAC est donc **conservé jusqu'à la première retranscription réussie** (ou en cas d'échec), puis supprimé.
S'il n'existe plus, la callable renvoie une erreur claire : importer un fichier .vtt/.srt, ou renvoyer la vidéo (ré-encodage
= nouvelle extraction). Une relance est refusée si un job est déjà en cours (moins de 3 h).

**Callables** : `adminTranscribeVideo({videoId})`, `adminSaveTranscript({videoId, language, segments, dropAuto})`
(passe `edited: true`, trie et valide les segments, journal d'audit), `adminProposeCues({courseId, lessonId, apply})`.

**Proposition de cues (`adminProposeCues`)** : lit les slides visibles du deck (`courses/{c}/decks/{lessonId}/slides`,
triées par `order`, `hidden` exclues — l'index `slide` des cues est la position parmi ces slides) et la retranscription
de la vidéo de la leçon. `alignSlides` (shared) normalise les mots (sans accents ni mots outils, racine grossière),
puis une programmation dynamique attribue à chaque slide une fenêtre contiguë de segments en maximisant la similarité
script/fenêtre (Dice pondéré IDF). Une slide jamais prononcée n'a pas de cue (`start: null` dans la réponse). Les
étapes (`step`) sont réparties dans la fenêtre (aux paragraphes du script s'il y en a `steps + 1`). Avec `apply: true`,
écrit `lesson.cues` (audité `lesson.cues.propose`) ; sinon, renvoie seulement la proposition.

### Paramètres (functions/.env)

| Nom | Défaut | Rôle |
|---|---|---|
| `TRANSCRIBE_ENABLED` | `true` | `false` désactive la retranscription automatique (statut `error` explicite, import de sous-titres seul). |
| `SPEECH_LOCATION` | `europe-west4` | Région Speech-to-Text v2 (point de terminaison `{région}-speech.googleapis.com`). |
| `SPEECH_MODEL` | `chirp_2` | Modèle Speech-to-Text v2. |

Choix du modèle (vérifié en novembre 2026 dans la documentation Google — revérifier, l'offre évolue) :
- **`chirp_2` @ `europe-west4`** (défaut) : fr-FR pris en charge, horodatage par mot, BatchRecognize jusqu'à 8 h d'audio.
- **`chirp_3` @ `eu`** (multi-région UE, GA) : modèle plus récent, mais BatchRecognize limité à 20 min d'audio quand
  l'horodatage par mot est demandé. Au-delà de 19 min, la fonction le désactive automatiquement et répartit le texte
  de chaque résultat sur sa durée (segments un peu moins précis). Pour l'utiliser : `SPEECH_LOCATION=eu`, `SPEECH_MODEL=chirp_3`.
- Dans les deux cas, les données restent dans l'UE (bucket UE + région Speech UE).

### Mise en service (une fois, après déploiement)

1. **Activer l'API** : `gcloud services enable speech.googleapis.com --project <PROJET>`.
2. **IAM** : le compte de service des Functions (par défaut `<NUMÉRO>-compute@developer.gserviceaccount.com`) doit
   avoir **`roles/speech.client`** (Cloud Speech Client) :
   `gcloud projects add-iam-policy-binding <PROJET> --member=serviceAccount:<NUMÉRO>-compute@developer.gserviceaccount.com --role=roles/speech.client`.
   Comme pour `transcodeVideo`, il doit aussi pouvoir mettre des tâches en file (`roles/cloudtasks.enqueuer`) et
   invoquer la fonction (`roles/run.invoker`) — en général automatique.
3. **Accès au bucket** : Speech-to-Text lit le FLAC avec son agent de service
   `service-<NUMÉRO>@gcp-sa-speech.iam.gserviceaccount.com`, qui a accès par défaut aux buckets **du même projet**
   (bucket Firebase par défaut). Si le bucket est dans un autre projet ou si l'accès a été restreint, lui accorder
   `roles/storage.objectViewer` sur le bucket.
4. Tester : envoyer une vidéo courte avec de la parole, puis ouvrir « Retranscription » dans `/admin/videos`.
   Les erreurs d'accès apparaissent en français dans le panneau (et en détail dans les journaux de `transcribeVideo`).

### Coûts (ordre de grandeur, tarifs Google publics à revérifier)
- Speech-to-Text v2 (Chirp, reconnaissance standard) : environ **0,016 $/min, soit ~1 $ par heure de vidéo**
  (dégressif au-delà de 500 000 min/mois). Une relance est facturée à nouveau ; une correction manuelle est gratuite.
- Extraction ffmpeg : quelques secondes de plus dans `transcodeVideo`. Stockage du FLAC : ~100 Mo par heure, supprimé
  après succès. `transcribeVideo` attend l'opération (≈ 1 à 5 min pour 45 min d'audio) : coût Cloud Run négligeable.
- Option non activée : le mode `DYNAMIC_BATCHING` de BatchRecognize coûte nettement moins cher mais peut mettre
  jusqu'à 24 h ; il demanderait de suivre l'opération sur plusieurs essais de tâche.

## Limites (honnêteté)

Sans DRM (Widevine/FairPlay), un utilisateur déterminé peut enregistrer son écran ou capturer la clé depuis son
navigateur. Le dispositif rend l'extraction difficile (clé par vidéo, jetons de 10 min liés à l'appareil, limite
d'appareils et de débit, suspension immédiate des comptes bannis) et **chaque fuite est traçable** grâce au filigrane
dynamique. Les lecteurs HLS natifs (Safari iOS sans hls.js) ne peuvent pas envoyer l'en-tête `Authorization` :
le front doit utiliser hls.js (ManagedMediaSource, iOS ≥ 17.1).
