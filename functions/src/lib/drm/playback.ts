/**
 * Phase 6 — DRM : choix de la forme de la réponse getPlayback selon la protection de la vidéo
 * (module PUR, testé : functions/test/drm.test.ts).
 */
import type { FnOutputs } from "@shared/api";
import type { DrmProviderId, VideoProtection } from "@shared/drm";
import type { TranscriptSegment } from "@shared/models";
import { CMAF_MANIFESTS } from "../cmaf";
import type { DrmLicenseServers } from "./types";

export interface PlaybackResponseInput {
  protection: VideoProtection | undefined;
  /** URL d'un fichier publié de la vidéo (master.m3u8, manifest.mpd). */
  objectUrl: (name: string) => string;
  token: string;
  expiresAt: number;
  watermark: string;
  transcript: TranscriptSegment[] | null;
  /** Requis pour une vidéo DRM : fournisseur prêt + serveurs de licences signés pour cet élève. */
  drm?: { provider: Exclude<DrmProviderId, "none">; servers: DrmLicenseServers; requireHardware: boolean } | null;
}

export function buildPlaybackResponse(i: PlaybackResponseInput): FnOutputs["getPlayback"] {
  const common = { token: i.token, expiresAt: i.expiresAt, watermark: i.watermark, transcript: i.transcript };
  if (i.protection !== "drm") {
    return { ...common, masterUrl: i.objectUrl(CMAF_MANIFESTS.hls), protection: "aes128", drm: null };
  }
  if (!i.drm) throw new Error("Vidéo DRM sans configuration de licences");
  const hlsUrl = i.objectUrl(CMAF_MANIFESTS.hls);
  return {
    ...common,
    masterUrl: hlsUrl,
    protection: "drm",
    drm: {
      provider: i.drm.provider,
      dashUrl: i.objectUrl(CMAF_MANIFESTS.dash),
      hlsUrl,
      widevine: i.drm.servers.widevine,
      playready: i.drm.servers.playready,
      fairplay: i.drm.servers.fairplay,
      requireHardware: i.drm.requireHardware,
    },
  };
}
