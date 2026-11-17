import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildFfmpegHlsArgs, parseProgressTime, parseSourceInfo, pickRenditions, rewritePlaylist } from "../src/lib/hls";
import { isReservedName } from "../src/lib/names";

const STDERR = `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'source':
  Duration: 00:12:34.56, start: 0.000000, bitrate: 2500 kb/s
  Stream #0:0[0x1](und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 1920x1080 [SAR 1:1 DAR 16:9], 2300 kb/s, 25 fps, 25 tbr, 12800 tbn (default)
  Stream #0:1[0x2](und): Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s (default)
At least one output file must be specified`;

describe("analyse ffmpeg", () => {
  it("extrait durée, taille, fps et audio", () => {
    expect(parseSourceInfo(STDERR)).toEqual({ durationSec: 754.56, width: 1920, height: 1080, fps: 25, hasAudio: true });
  });
  it("lit la progression", () => {
    expect(parseProgressTime("frame=  100 fps= 50 time=00:00:04.00 bitrate=... time=00:01:02.50 speed=2x")).toBe(62.5);
    expect(parseProgressTime("nothing here")).toBeNull();
  });
  it("choisit les rendus selon la source", () => {
    expect(pickRenditions(1080).map((r) => r.name)).toEqual(["480p", "720p", "1080p"]);
    expect(pickRenditions(720).map((r) => r.name)).toEqual(["480p", "720p"]);
    expect(pickRenditions(360).map((r) => r.name)).toEqual(["360p"]);
  });
  it("construit une commande ffmpeg cohérente", () => {
    const args = buildFfmpegHlsArgs({
      input: "in.mp4",
      outDir: "out",
      keyInfoFile: "k.info",
      renditions: pickRenditions(720),
      fps: 25,
      hasAudio: true,
      join: path.posix.join,
    });
    const s = args.join(" ");
    expect(s).toContain("split=2[s0][s1]");
    expect(s).toContain("-g 150 -keyint_min 150");
    expect(s).toContain("-var_stream_map v:0,a:0,name:480p v:1,a:1,name:720p");
    expect(args.at(-1)).toBe("out/%v.m3u8");
  });
});

describe("rewritePlaylist", () => {
  it("rend absolues les URI relatives et conserve les absolues", () => {
    const master = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\n480p.m3u8\n";
    expect(rewritePlaylist(master, (r) => `https://x/${r}`)).toBe("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nhttps://x/480p.m3u8\n");
    const variant =
      '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://site/api/video-key?v=abc",IV=0x00\n#EXTINF:6.0,\n480p_0000.ts\n#EXT-X-ENDLIST';
    const out = rewritePlaylist(variant, (r) => `https://x/${encodeURIComponent(r)}`);
    expect(out).toContain('URI="https://site/api/video-key?v=abc"');
    expect(out).toContain("\nhttps://x/480p_0000.ts\n");
  });
});

describe("pseudos réservés", () => {
  it("bloque les variantes d'admin/modérateur/marque", () => {
    for (const n of ["Admin", "l'ADM1N", "Modérateur Paul", "moderator", "Finance-Campus officiel"]) expect(isReservedName(n)).toBe(true);
    for (const n of ["Paul", "Marie D.", "Analyste92"]) expect(isReservedName(n)).toBe(false);
  });
});
