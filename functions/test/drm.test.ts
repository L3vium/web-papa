/** Phase 6 — DRM : adaptateurs de licences, construction des commandes d'empaquetage, forme de getPlayback. */
import { createDecipheriv, createHmac } from "node:crypto";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { axinom, axinomEncryptKey, axinomMessage, type AxinomConfig } from "../src/lib/drm/axinom";
import { DOVERUNNER_TOKEN_HEADER, doveRunner, doveRunnerPolicy, doveRunnerToken, encryptPolicy, type DoveRunnerConfig } from "../src/lib/drm/doverunner";
import { buildPlaybackResponse } from "../src/lib/drm/playback";
import { pseudonymousUserId, type DrmLicenseContext } from "../src/lib/drm/types";
import { buildFfmpegCmafArgs, buildPackagerArgs, encodeTemplatePath, generateDrmKeys, kidToUuid, rewriteMpd, type DrmContentKey } from "../src/lib/cmaf";
import { pickRenditions } from "../src/lib/hls";

const KEYS: DrmContentKey[] = [
  { label: "VIDEO", kidHex: "5815e63b495131b092ae994507921f19", keyHex: "00112233445566778899aabbccddeeff", ivHex: "e3fe7043476942115bba3e3cbeb18d75" },
  { label: "AUDIO", kidHex: "d42cff0a0d610dd84ce8b7435a1c071b", keyHex: "ffeeddccbbaa99887766554433221100", ivHex: "f30a5f18e52695d2d02bbfcc2ae76e1c" },
];

const ctx = (over: Partial<DrmLicenseContext> = {}): DrmLicenseContext => ({
  uid: "uid_eleve_1",
  contentId: "vid_123",
  keys: KEYS,
  requireHardware: false,
  requireHdcp: false,
  now: new Date("2026-11-17T10:00:00.000Z"),
  licenseDurationSec: 4 * 3600,
  ...over,
});

const decodeToken = (t: string) => JSON.parse(Buffer.from(t, "base64").toString("utf8")) as Record<string, unknown>;

describe("DoveRunner — vecteur de test officiel (license-token-tutorial)", () => {
  // https://docs.doverunner.com/content-security/multi-drm/license/license-token-tutorial/
  const input = {
    drmType: "Widevine" as const,
    siteId: "TUTO",
    siteKey: "lU5D8s3PWoLls3PWFWkClULlFWk5D8oC",
    accessKey: "LT2FVJDp2Xr018zf4Di6lzvNOv3DKP20",
    userId: "test-user",
    cid: "bigbuckbunny",
    policy: '{"policy_version":2,"playback_policy":{"persistent":false}}',
    timestamp: "2021-11-11T07:28:41Z",
  };

  it("chiffre la politique (AES-256-CBC, IV fixe)", () => {
    expect(encryptPolicy(input.policy, input.siteKey)).toBe("sX7DEMZ1S2xaMoIt76m+yDwylZRVJ2Gzs2I1b0+mzL0X9FcJ43aAloqI5noG2iyC57AagPl2jY9mxCL/WqNabQ==");
  });

  it("produit exactement le jeton publié", () => {
    const token = doveRunnerToken(input);
    expect(decodeToken(token).hash).toBe("o6dD1qJbdrQvU86JUxZiKf8WBo0BH6oc+kN8CVNk2rM=");
    expect(token).toBe(
      "eyJkcm1fdHlwZSI6IldpZGV2aW5lIiwic2l0ZV9pZCI6IlRVVE8iLCJ1c2VyX2lkIjoidGVzdC11c2VyIiwiY2lkIjoiYmlnYnVja2J1bm55IiwicG9saWN5Ijoic1g3REVNWjFTMnhhTW9JdDc2bSt5RHd5bFpSVkoyR3pzMkkxYjArbXpMMFg5RmNKNDNhQWxvcUk1bm9HMml5QzU3QWFnUGwyalk5bXhDTC9XcU5hYlE9PSIsInRpbWVzdGFtcCI6IjIwMjEtMTEtMTFUMDc6Mjg6NDFaIiwiaGFzaCI6Im82ZEQxcUpiZHJRdlU4NkpVeFppS2Y4V0JvMEJINm9jK2tOOENWTmsyck09IiwicmVzcG9uc2VfZm9ybWF0Ijoib3JpZ2luYWwiLCJrZXlfcm90YXRpb24iOmZhbHNlfQ==",
    );
  });

  it("refuse une site key de mauvaise longueur", () => {
    expect(() => encryptPolicy("{}", "trop-courte")).toThrow();
  });
});

describe("DoveRunner — politique et serveurs de licences", () => {
  const cfg: DoveRunnerConfig = {
    siteId: "TUTO",
    siteKey: "lU5D8s3PWoLls3PWFWkClULlFWk5D8oC",
    accessKey: "LT2FVJDp2Xr018zf4Di6lzvNOv3DKP20",
    licenseUrl: "https://drm-license.doverunner.com/ri/licenseManager.do",
    fpsCertUrl: "",
  };

  it("politique : licence non persistante, clés externes par piste, niveaux logiciels par défaut", () => {
    const p = doveRunnerPolicy(ctx()) as any;
    expect(p.policy_version).toBe(2);
    expect(p.playback_policy).toEqual({ persistent: false, expire_date: "2026-11-17T14:00:00Z" });
    expect(p.external_key.mpeg_cenc).toEqual([
      { track_type: "ALL_VIDEO", key_id: KEYS[0]!.kidHex, key: KEYS[0]!.keyHex, iv: KEYS[0]!.ivHex },
      { track_type: "AUDIO", key_id: KEYS[1]!.kidHex, key: KEYS[1]!.keyHex, iv: KEYS[1]!.ivHex },
    ]);
    expect(p.external_key.hls_aes[0]).toEqual({ track_type: "ALL_VIDEO", key: KEYS[0]!.keyHex, iv: KEYS[0]!.ivHex });
    const video = p.security_policy.find((s: any) => s.track_type === "ALL_VIDEO");
    expect(video.widevine.security_level).toBe(1);
    expect(video.playready.security_level).toBe(2000);
    expect(video.widevine.required_hdcp_version).toBe("HDCP_NONE");
  });

  it("politique : matériel + HDCP exigés pour la vidéo, jamais pour l'audio", () => {
    const p = doveRunnerPolicy(ctx({ requireHardware: true, requireHdcp: true })) as any;
    const video = p.security_policy.find((s: any) => s.track_type === "ALL_VIDEO");
    const audio = p.security_policy.find((s: any) => s.track_type === "AUDIO");
    expect(video.widevine.security_level).toBe(4);
    expect(video.playready.security_level).toBe(3000);
    expect(video.widevine.required_hdcp_version).toBe("HDCP_V1");
    expect(video.fairplay.hdcp_enforcement).toBe(0);
    expect(audio.playready.security_level).toBe(2000);
  });

  it("un jeton par système, pseudonyme de l'élève, contenu = videoId", () => {
    const s = doveRunner.licenseServers(cfg, ctx());
    const types = [s.widevine, s.playready, s.fairplay].map((x) => decodeToken(x!.headers[DOVERUNNER_TOKEN_HEADER]!).drm_type);
    expect(types).toEqual(["Widevine", "PlayReady", "FairPlay"]);
    const t = decodeToken(s.widevine!.headers[DOVERUNNER_TOKEN_HEADER]!);
    expect(t.user_id).toBe(pseudonymousUserId("uid_eleve_1"));
    expect(t.user_id).not.toContain("uid_eleve_1");
    expect(t.cid).toBe("vid_123");
    expect(t.timestamp).toBe("2026-11-17T10:00:00Z");
    // La clé de contenu n'apparaît jamais en clair dans le jeton remis au navigateur.
    expect(Buffer.from(s.widevine!.headers[DOVERUNNER_TOKEN_HEADER]!, "base64").toString("utf8")).not.toContain(KEYS[0]!.keyHex);
    expect(s.fairplay).toMatchObject({
      url: cfg.licenseUrl,
      certificateUrl: "https://drm-license.doverunner.com/ri/fpsCert.do?siteId=TUTO",
      requestFormat: "spc-form",
      responseFormat: "base64",
    });
  });

  it("signale les paramètres manquants sans divulguer de valeur", () => {
    expect(doveRunner.missing(cfg, { secrets: true })).toEqual([]);
    const bad = doveRunner.missing({ ...cfg, siteId: "", siteKey: "x", accessKey: "" }, { secrets: true });
    expect(bad.join(" ")).toContain("DRM_DOVERUNNER_SITE_ID");
    expect(bad.join(" ")).toContain("DRM_DOVERUNNER_SITE_KEY");
    expect(bad.join(" ")).not.toContain("lU5D8s3P");
    expect(doveRunner.missing({ ...cfg, siteKey: "", accessKey: "" }, { secrets: false })).toEqual([]);
    expect(doveRunner.hosts(cfg)).toEqual(["https://drm-license.doverunner.com"]);
  });
});

describe("Axinom — message de licence", () => {
  const comKey = Buffer.alloc(32, 7);
  const cfg: AxinomConfig = {
    comKeyId: "6a7a4d1c-0c4e-4a1b-9f39-7a0e0b5b8c11",
    comKey: comKey.toString("base64"),
    widevineUrl: "https://drm-widevine-licensing.axprod.net/AcquireLicense",
    playreadyUrl: "https://drm-playready-licensing.axprod.net/AcquireLicense",
    fairplayUrl: "https://drm-fairplay-licensing.axprod.net/AcquireLicense",
    fpsCertUrl: "https://example.org/fairplay.der",
  };

  it("chiffre la clé (AES-256-CBC sans remplissage, IV = KID) de façon réversible", () => {
    const enc = Buffer.from(axinomEncryptKey(KEYS[0]!.keyHex, KEYS[0]!.kidHex, comKey), "base64");
    const d = createDecipheriv("aes-256-cbc", comKey, Buffer.from(KEYS[0]!.kidHex, "hex"));
    d.setAutoPadding(false);
    expect(Buffer.concat([d.update(enc), d.final()]).toString("hex")).toBe(KEYS[0]!.keyHex);
  });

  it("JWT HS256 vérifiable, licence non persistante, SL3000 si matériel exigé", () => {
    const s = axinom.licenseServers(cfg, ctx({ requireHardware: true }));
    const jwt = s.widevine!.headers["X-AxDRM-Message"]!;
    const [h, b, sig] = jwt.split(".");
    expect(createHmac("sha256", comKey).update(`${h}.${b}`).digest("base64url")).toBe(sig);
    const payload = JSON.parse(Buffer.from(b!, "base64url").toString("utf8"));
    expect(payload.com_key_id).toBe(cfg.comKeyId);
    expect(payload.message.license.allow_persistence).toBe(false);
    expect(payload.message.content_keys_source.inline[0].id).toBe(kidToUuid(KEYS[0]!.kidHex));
    expect(payload.message.content_key_usage_policies[0].playready.min_device_security_level).toBe(3000);
    expect(JSON.stringify(axinomMessage(cfg, ctx()))).not.toContain(KEYS[0]!.keyHex);
    expect(s.fairplay).toMatchObject({ requestFormat: "raw", responseFormat: "raw", certificateUrl: cfg.fpsCertUrl });
  });
});

describe("CMAF — ffmpeg et Shaka Packager", () => {
  const rends = pickRenditions(720);

  it("génère des clés distinctes et bien formées", () => {
    const k = generateDrmKeys(true);
    expect(k.map((x) => x.label)).toEqual(["VIDEO", "AUDIO"]);
    for (const x of k) for (const v of [x.kidHex, x.keyHex, x.ivHex]) expect(v).toMatch(/^[0-9a-f]{32}$/);
    expect(k[0]!.kidHex).not.toBe(k[1]!.kidHex);
    expect(generateDrmKeys(false)).toHaveLength(1);
  });

  it("ffmpeg : un MP4 vidéo par rendu + un MP4 audio, GOP aligné", () => {
    const args = buildFfmpegCmafArgs({ input: "in.mp4", workDir: "w", renditions: rends, fps: 25, hasAudio: true, join: path.posix.join });
    const s = args.join(" ");
    expect(s).toContain("split=2[s0][s1]");
    expect(args.filter((a) => a === "-g")).toHaveLength(2);
    expect(s).toContain("-g 150 -keyint_min 150");
    expect(args).toContain("w/src_480p.mp4");
    expect(args).toContain("w/src_720p.mp4");
    expect(args.at(-1)).toBe("w/src_audio.mp4");
    expect(buildFfmpegCmafArgs({ input: "in.mp4", workDir: "w", renditions: rends, fps: 25, hasAudio: false, join: path.posix.join })).not.toContain("w/src_audio.mp4");
  });

  it("packager : cbcs, clés brutes VIDEO/AUDIO, DASH + HLS, aucun clear lead", () => {
    const args = buildPackagerArgs({ workDir: "w", outDir: "o", renditions: rends, hasAudio: true, keys: KEYS, join: path.posix.join });
    expect(args[0]).toBe("in=w/src_480p.mp4,stream=video,init_segment=o/v480p_init.mp4,segment_template=o/v480p_$Number$.m4s,playlist_name=v480p.m3u8,drm_label=VIDEO");
    expect(args[2]).toContain("stream=audio");
    expect(args[2]).toContain("drm_label=AUDIO");
    const opt = (name: string) => args[args.indexOf(name) + 1];
    expect(opt("--protection_scheme")).toBe("cbcs");
    expect(args).toContain("--enable_raw_key_encryption");
    expect(opt("--keys")).toBe(
      `label=VIDEO:key_id=${KEYS[0]!.kidHex}:key=${KEYS[0]!.keyHex}:iv=${KEYS[0]!.ivHex},label=AUDIO:key_id=${KEYS[1]!.kidHex}:key=${KEYS[1]!.keyHex}:iv=${KEYS[1]!.ivHex}`,
    );
    expect(opt("--protection_systems")).toBe("Widevine,PlayReady,FairPlay");
    expect(opt("--clear_lead")).toBe("0");
    expect(opt("--mpd_output")).toBe("o/manifest.mpd");
    expect(opt("--hls_master_playlist_output")).toBe("o/master.m3u8");
    expect(args).toContain("--generate_static_live_mpd");
    expect(args).not.toContain("--hls_key_uri"); // skd:// par KID, généré par le packager
  });

  it("packager : refuse des clés mal formées ou manquantes", () => {
    const bad = [{ ...KEYS[0]!, keyHex: "zz" }];
    expect(() => buildPackagerArgs({ workDir: "w", outDir: "o", renditions: rends, hasAudio: false, keys: bad, join: path.posix.join })).toThrow();
    expect(() => buildPackagerArgs({ workDir: "w", outDir: "o", renditions: rends, hasAudio: true, keys: [KEYS[0]!], join: path.posix.join })).toThrow(/AUDIO/);
  });

  it("MPD (repli Firebase) : URL absolues, gabarit $Number$ intact", () => {
    const mpd = `<SegmentTemplate timescale="12800" initialization="v480p_init.mp4" media="v480p_$Number$.m4s" startNumber="1"/><BaseURL>https://cdn.example/x/</BaseURL>`;
    const out = rewriteMpd(mpd, (rel) => `https://fb/o/${encodeTemplatePath(`hls/vid/${rel}`)}?alt=media`);
    expect(out).toContain('initialization="https://fb/o/hls%2Fvid%2Fv480p_init.mp4?alt=media"');
    expect(out).toContain('media="https://fb/o/hls%2Fvid%2Fv480p_$Number$.m4s?alt=media"');
    expect(out).toContain("<BaseURL>https://cdn.example/x/</BaseURL>");
    expect(encodeTemplatePath("a/b_$Number%05d$.m4s")).toBe("a%2Fb_$Number%05d$.m4s");
  });
});

describe("getPlayback — forme de la réponse", () => {
  const base = {
    objectUrl: (n: string) => `https://cdn.example/videos/v1/${n}`,
    token: "t",
    expiresAt: 1,
    watermark: "w",
    transcript: null,
  };

  it("AES-128 (vidéos existantes) : champs historiques inchangés, pas de DRM", () => {
    const r = buildPlaybackResponse({ ...base, protection: undefined });
    expect(r).toEqual({ masterUrl: "https://cdn.example/videos/v1/master.m3u8", token: "t", expiresAt: 1, watermark: "w", transcript: null, protection: "aes128", drm: null });
  });

  it("DRM : manifestes DASH + HLS et serveurs de licences du fournisseur", () => {
    const servers = doveRunner.licenseServers(
      { siteId: "TUTO", siteKey: "lU5D8s3PWoLls3PWFWkClULlFWk5D8oC", accessKey: "a", licenseUrl: "https://drm-license.doverunner.com/ri/licenseManager.do", fpsCertUrl: "" },
      ctx(),
    );
    const r = buildPlaybackResponse({ ...base, protection: "drm", drm: { provider: "doverunner", servers, requireHardware: true } });
    expect(r.protection).toBe("drm");
    expect(r.masterUrl).toBe("https://cdn.example/videos/v1/master.m3u8");
    expect(r.drm).toMatchObject({
      provider: "doverunner",
      dashUrl: "https://cdn.example/videos/v1/manifest.mpd",
      hlsUrl: "https://cdn.example/videos/v1/master.m3u8",
      requireHardware: true,
    });
    expect(r.drm?.widevine?.headers[DOVERUNNER_TOKEN_HEADER]).toBeTruthy();
  });

  it("DRM sans configuration de licences : erreur (jamais de réponse incomplète)", () => {
    expect(() => buildPlaybackResponse({ ...base, protection: "drm" })).toThrow();
  });
});
