import { describe, expect, it } from "vitest";
import { signPlaybackToken, verifyPlaybackToken } from "../src/lib/playbackToken";

const SECRET = "test-secret-0123456789abcdef0123456789abcdef";
const NOW = 1_800_000_000;
const payload = { uid: "user123456789", videoId: "vid_ABC-1", deviceId: "device-0001", exp: NOW + 600 };

describe("playbackToken", () => {
  it("signe puis vérifie un jeton valide", () => {
    const token = signPlaybackToken(payload, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(verifyPlaybackToken(token, SECRET, NOW)).toEqual(payload);
  });

  it("refuse un payload modifié", () => {
    const token = signPlaybackToken(payload, SECRET);
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...payload, videoId: "other" })).toString("base64url");
    expect(verifyPlaybackToken(`${forged}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it("refuse une signature altérée", () => {
    const token = signPlaybackToken(payload, SECRET);
    const last = token.at(-1) === "A" ? "B" : "A";
    expect(verifyPlaybackToken(token.slice(0, -1) + last, SECRET, NOW)).toBeNull();
    expect(verifyPlaybackToken(token.split(".")[0] + ".", SECRET, NOW)).toBeNull();
  });

  it("refuse un jeton signé avec un autre secret", () => {
    const token = signPlaybackToken(payload, "another-secret");
    expect(verifyPlaybackToken(token, SECRET, NOW)).toBeNull();
  });

  it("refuse un jeton expiré", () => {
    const token = signPlaybackToken(payload, SECRET);
    expect(verifyPlaybackToken(token, SECRET, payload.exp)).toBeNull();
    expect(verifyPlaybackToken(token, SECRET, payload.exp + 1)).toBeNull();
    expect(verifyPlaybackToken(token, SECRET, payload.exp - 1)).not.toBeNull();
  });

  it("refuse les entrées malformées", () => {
    for (const bad of [undefined, null, "", "abc", "a.b.c", ".", "x".repeat(5000)]) {
      expect(verifyPlaybackToken(bad as string, SECRET, NOW)).toBeNull();
    }
    expect(verifyPlaybackToken(signPlaybackToken(payload, SECRET), "", NOW)).toBeNull();
  });

  it("refuse un payload signé mais de forme invalide", () => {
    const bad = signPlaybackToken({ ...payload, uid: "" }, SECRET);
    expect(verifyPlaybackToken(bad, SECRET, NOW)).toBeNull();
  });
});
