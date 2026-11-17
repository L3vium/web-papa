/**
 * Phase 6 — DRM : callables d'administration.
 *   - adminReencodeVideo : « remplacer la source » d'une vidéo existante (la source brute est supprimée après
 *     chaque encodage, un réencodage exige donc un nouvel envoi). Même videoId → les leçons liées sont conservées.
 *   - adminDrmStatus : état de la configuration DRM (lecture seule, jamais de valeur secrète).
 */
import { DRM_PROVIDER_LABELS } from "@shared/drm";
import { paths, storagePaths, type Video } from "@shared/models";
import { db, FieldValue } from "./lib/admin";
import { audit } from "./lib/audit";
import { callable, HttpsError } from "./lib/callable";
import { drmRuntime } from "./lib/drm";
import { drmSecretsForDeploy } from "./lib/params";
import { resolvePackager } from "./lib/transcode";

export const adminReencodeVideo = callable("adminReencodeVideo", { role: "admin" }, async ({ videoId, protection }, ctx) => {
  const ref = db.doc(paths.video(videoId));
  const snap = await ref.get();
  const video = snap.data() as Video | undefined;
  if (!video) throw new HttpsError("not-found", "Vidéo introuvable.");
  if (video.status === "processing" || video.status === "uploaded") {
    throw new HttpsError("failed-precondition", "Un encodage est déjà en cours pour cette vidéo.");
  }
  if (protection === "drm") {
    const cfg = drmRuntime({ secrets: false });
    if (!cfg.ready) {
      throw new HttpsError(
        "failed-precondition",
        cfg.provider === "none"
          ? "Aucun fournisseur DRM n'est configuré (DRM_PROVIDER). Voir Réglages → DRM."
          : `Configuration DRM incomplète : ${cfg.missing.join(" ; ")}.`,
      );
    }
    if (!resolvePackager().path) throw new HttpsError("failed-precondition", "Shaka Packager est introuvable sur le serveur. Voir Réglages → DRM.");
  }
  // La vidéo reste lisible (statut inchangé) jusqu'à la fin de l'envoi ; l'encodage démarre à la réception du fichier.
  await ref.update({ requestedProtection: protection, updatedAt: FieldValue.serverTimestamp() });
  await audit(ctx.uid, "video.reencode", paths.video(videoId), { protection, previous: video.protection ?? "aes128" });
  return { videoId, uploadPath: storagePaths.rawVideo(videoId) };
});

export const adminDrmStatus = callable("adminDrmStatus", { role: "admin", fn: { secrets: drmSecretsForDeploy() } }, async () => {
  const cfg = drmRuntime({ secrets: true });
  const packager = resolvePackager();
  const missing = [...cfg.missing];
  if (cfg.provider !== "none" && !packager.path) {
    missing.push(packager.source === "param" ? "SHAKA_PACKAGER_PATH (fichier introuvable)" : "binaire Shaka Packager (paquet npm shaka-packager)");
  }
  const ready = db.collection(paths.videos()).where("status", "==", "ready");
  const [drmCount, allCount] = await Promise.all([ready.where("protection", "==", "drm").count().get(), ready.count().get()]);
  const drm = drmCount.data().count;
  const packagingReady = cfg.provider !== "none" && drmRuntime({ secrets: false }).ready && !!packager.path;
  return {
    provider: cfg.provider,
    providerLabel: DRM_PROVIDER_LABELS[cfg.provider],
    licensingReady: cfg.provider !== "none" && cfg.ready,
    packagingReady,
    requireHardware: cfg.requireHardware,
    requireHdcp: cfg.requireHdcp,
    missing,
    packager: { found: !!packager.path, source: packager.source, path: packager.path },
    licenseHosts: cfg.hosts,
    videos: { drm, aes128: Math.max(0, allCount.data().count - drm) },
  };
});
