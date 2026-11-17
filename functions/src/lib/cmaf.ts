/**
 * Phase 6 — DRM : construction PURE (aucune dépendance Firebase) des commandes d'encodage CMAF.
 *
 *   1. ffmpeg : une passe → un MP4 H.264 par rendu (vidéo seule) + un MP4 AAC (audio seul),
 *      images clés alignées sur SEGMENT_SECONDS (mêmes réglages que le chemin HLS AES-128) ;
 *   2. Shaka Packager : CMAF fMP4 chiffré CENC « cbcs » (un seul jeu de segments pour Widevine,
 *      PlayReady et FairPlay), manifestes DASH (manifest.mpd) + HLS (master.m3u8).
 *
 * Deux clés par vidéo : VIDEO et AUDIO. PlayReady SL3000 (DRM matériel Windows) ne s'applique
 * qu'à la vidéo : l'audio doit utiliser une clé distincte, déchiffrable avec une politique logicielle.
 * Tous les fichiers sont produits à plat dans `outDir` (envoi R2 / Firebase identique au HLS).
 */
import { randomBytes } from "node:crypto";
import { SEGMENT_SECONDS, type Rendition } from "./hls";

export type DrmKeyLabel = "VIDEO" | "AUDIO";

/** Clé de contenu (hex minuscule, 16 octets). Ne quitte jamais le serveur en clair. */
export interface DrmContentKey {
  label: DrmKeyLabel;
  kidHex: string;
  keyHex: string;
  /** IV constant cbcs (16 octets) : requis par FairPlay (transmis au fournisseur avec la clé). */
  ivHex: string;
}

export const CMAF_MANIFESTS = { hls: "master.m3u8", dash: "manifest.mpd" } as const;
export const CMAF_AUDIO_SOURCE = "src_audio.mp4";
export const cmafVideoSource = (r: Rendition) => `src_${r.name}.mp4`;

const HEX32 = /^[0-9a-f]{32}$/;

/** KID au format UUID (8-4-4-4-12), forme utilisée par la plupart des fournisseurs. */
export function kidToUuid(kidHex: string): string {
  const h = kidHex.toLowerCase();
  if (!HEX32.test(h)) throw new Error("KID invalide");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Tire des clés, KID et IV aléatoires (CSPRNG) pour une vidéo. */
export function generateDrmKeys(hasAudio: boolean, rand: (n: number) => Buffer = randomBytes): DrmContentKey[] {
  const labels: DrmKeyLabel[] = hasAudio ? ["VIDEO", "AUDIO"] : ["VIDEO"];
  return labels.map((label) => ({
    label,
    kidHex: rand(16).toString("hex"),
    keyHex: rand(16).toString("hex"),
    ivHex: rand(16).toString("hex"),
  }));
}

export function assertValidKeys(keys: DrmContentKey[]): void {
  if (!keys.length) throw new Error("Aucune clé DRM");
  for (const k of keys) {
    if (!HEX32.test(k.kidHex) || !HEX32.test(k.keyHex) || !HEX32.test(k.ivHex)) throw new Error(`Clé DRM ${k.label} mal formée`);
  }
  if (new Set(keys.map((k) => k.kidHex)).size !== keys.length) throw new Error("KID en double");
}

export interface FfmpegCmafArgs {
  input: string;
  workDir: string; // MP4 intermédiaires (non publiés)
  renditions: Rendition[];
  fps: number;
  hasAudio: boolean;
  join: (...p: string[]) => string;
}

/** Une passe ffmpeg : split + scale → un MP4 vidéo par rendu, + un MP4 audio (AAC stéréo 48 kHz). */
export function buildFfmpegCmafArgs(o: FfmpegCmafArgs): string[] {
  const n = o.renditions.length;
  const gop = Math.max(1, Math.round(o.fps * SEGMENT_SECONDS));
  const split = `[0:v]split=${n}${o.renditions.map((_, i) => `[s${i}]`).join("")}`;
  const scales = o.renditions.map((r, i) => `[s${i}]scale=-2:${r.height}:flags=bicubic,format=yuv420p[v${i}]`);
  const args: string[] = ["-hide_banner", "-nostdin", "-y", "-i", o.input, "-filter_complex", [split, ...scales].join(";")];
  o.renditions.forEach((r, i) => {
    args.push(
      "-map", `[v${i}]`,
      "-an",
      "-c:v", "libx264",
      "-b:v", `${r.videoKbps}k`,
      "-maxrate:v", `${Math.round(r.videoKbps * 1.1)}k`,
      "-bufsize:v", `${r.videoKbps * 2}k`,
      "-preset", "veryfast",
      "-profile:v", "main",
      "-g", String(gop),
      "-keyint_min", String(gop),
      "-sc_threshold", "0",
      "-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SECONDS})`,
      o.join(o.workDir, cmafVideoSource(r)),
    );
  });
  if (o.hasAudio) {
    const audioKbps = Math.max(...o.renditions.map((r) => r.audioKbps));
    args.push("-map", "0:a:0", "-vn", "-c:a", "aac", "-b:a", `${audioKbps}k`, "-ac", "2", "-ar", "48000", o.join(o.workDir, CMAF_AUDIO_SOURCE));
  }
  return args;
}

export interface PackagerArgs {
  workDir: string;
  outDir: string;
  renditions: Rendition[];
  hasAudio: boolean;
  keys: DrmContentKey[];
  join: (...p: string[]) => string;
}

/**
 * Arguments de Shaka Packager (≥ v3) : CMAF + CENC cbcs, clés brutes, PSSH Widevine/PlayReady générés,
 * HLS FairPlay (`skd://{KID en base64}` écrit par le packager, une URI par clé — vérifié avec v3.9.3),
 * DASH statique (SegmentTimeline), aucun « clear lead » (défaut : 5 s en clair).
 * Passer le tableau tel quel à spawn/execFile (jamais via un shell : `$Number$` doit rester littéral).
 */
export function buildPackagerArgs(o: PackagerArgs): string[] {
  assertValidKeys(o.keys);
  const video = o.keys.find((k) => k.label === "VIDEO");
  const audio = o.keys.find((k) => k.label === "AUDIO");
  if (!video) throw new Error("Clé VIDEO manquante");
  if (o.hasAudio && !audio) throw new Error("Clé AUDIO manquante");

  const out = (name: string) => o.join(o.outDir, name);
  const streams = o.renditions.map((r) =>
    [
      `in=${o.join(o.workDir, cmafVideoSource(r))}`,
      "stream=video",
      `init_segment=${out(`v${r.name}_init.mp4`)}`,
      `segment_template=${out(`v${r.name}_$Number$.m4s`)}`,
      `playlist_name=v${r.name}.m3u8`,
      "drm_label=VIDEO",
    ].join(","),
  );
  if (o.hasAudio) {
    streams.push(
      [
        `in=${o.join(o.workDir, CMAF_AUDIO_SOURCE)}`,
        "stream=audio",
        `init_segment=${out("a_init.mp4")}`,
        `segment_template=${out("a_$Number$.m4s")}`,
        "playlist_name=a.m3u8",
        "hls_group_id=audio",
        "hls_name=principal",
        "language=fr",
        "drm_label=AUDIO",
      ].join(","),
    );
  }
  const keys = o.keys
    .filter((k) => o.hasAudio || k.label === "VIDEO")
    .map((k) => `label=${k.label}:key_id=${k.kidHex}:key=${k.keyHex}:iv=${k.ivHex}`)
    .join(",");
  return [
    ...streams,
    "--protection_scheme", "cbcs",
    "--enable_raw_key_encryption",
    "--keys", keys,
    // Pas de CommonSystem : il ajouterait une clé HLS « identity » (KID en data:) inutile, voire trompeuse.
    "--protection_systems", "Widevine,PlayReady,FairPlay",
    "--clear_lead", "0",
    "--segment_duration", String(SEGMENT_SECONDS),
    "--generate_static_live_mpd",
    "--mpd_output", out(CMAF_MANIFESTS.dash),
    "--hls_master_playlist_output", out(CMAF_MANIFESTS.hls),
    "--hls_playlist_type", "VOD",
  ];
}

const XML_ATTR_URL = /\b(initialization|media|sourceURL)="([^"]+)"/g;

/**
 * Réécrit les URL relatives d'un MPD (attributs initialization/media/sourceURL et <BaseURL>) via `resolve`.
 * `resolve` reçoit le nom relatif (éventuellement avec `$Number$`) ; les URL absolues sont conservées.
 * Utilisé par le repli Firebase Storage, dont les URL encodent le chemin.
 */
export function rewriteMpd(xml: string, resolve: (relative: string) => string): string {
  const isAbs = (u: string) => /^[a-z][a-z0-9+.-]*:/i.test(u);
  return xml
    .replace(XML_ATTR_URL, (all, attr: string, url: string) => (isAbs(url) ? all : `${attr}="${resolve(url)}"`))
    .replace(/<BaseURL>([^<]*)<\/BaseURL>/g, (all, url: string) => (!url.trim() || isAbs(url.trim()) ? all : `<BaseURL>${resolve(url.trim())}</BaseURL>`));
}

/** Encode un chemin d'objet Firebase en conservant les gabarits DASH ($Number$…) intacts. */
export function encodeTemplatePath(objectPath: string): string {
  return encodeURIComponent(objectPath).replace(/%24(Number|RepresentationID|Bandwidth|Time)(%25[0-9a-zA-Z]+)?%24/g, (_m, name: string, fmt?: string) => `$${name}${fmt ? decodeURIComponent(fmt) : ""}$`);
}
