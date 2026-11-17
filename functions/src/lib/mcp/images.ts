/**
 * Images des supports déposées par Claude (outil upload_image).
 *  - type déterminé par les octets (signature), jamais par l'extension ou l'en-tête annoncé ;
 *  - PNG, JPEG, GIF, WebP, AVIF uniquement (pas de SVG : il peut embarquer du script) ;
 *  - ≤ 5 Mo ;
 *  - téléchargement https protégé contre la SSRF : résolution DNS vérifiée au moment de la connexion
 *    (adresses privées, boucle locale, lien local, métadonnées cloud refusées), pas de redirection
 *    suivie aveuglément, délai et taille bornés.
 */
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ImageType = { mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/avif"; ext: string };

/** Type d'image d'après la signature binaire, ou null si non autorisé. */
export function sniffImage(buf: Uint8Array): ImageType | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.length >= 6 && (b.subarray(0, 6).toString("latin1") === "GIF87a" || b.subarray(0, 6).toString("latin1") === "GIF89a")) return { mime: "image/gif", ext: "gif" };
  if (b.length >= 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (b.length >= 12 && b.subarray(4, 8).toString("latin1") === "ftyp" && /^avi[fs]$/.test(b.subarray(8, 12).toString("latin1"))) return { mime: "image/avif", ext: "avif" };
  return null;
}

/** Décode un base64 (avec ou sans préfixe data:) en refusant tout ce qui dépasse la taille maximale. */
export function decodeBase64Image(input: string): Buffer {
  const m = /^data:[a-z/+.-]+;base64,/i.exec(input);
  const b64 = (m ? input.slice(m[0].length) : input).replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(b64)) throw new Error("Base64 invalide.");
  if (Math.floor((b64.length * 3) / 4) > MAX_IMAGE_BYTES + 3) throw new Error("Image trop lourde (5 Mo maximum).");
  const buf = Buffer.from(b64, "base64");
  if (buf.length > MAX_IMAGE_BYTES) throw new Error("Image trop lourde (5 Mo maximum).");
  if (buf.length === 0) throw new Error("Image vide.");
  return buf;
}

/* ───────────────────────────── Anti-SSRF ───────────────────────────── */

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) blocked.addSubnet(net, prefix, "ipv6");

/** true si l'adresse IP ne doit jamais être contactée depuis le serveur. */
export function isForbiddenAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return blocked.check(mapped[1]!, "ipv4");
    return blocked.check(address, "ipv6");
  }
  return true;
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** Résolution DNS qui refuse les adresses internes — appliquée au moment de la connexion (pas de rebinding). */
function safeLookup(hostname: string, options: object, cb: LookupCb) {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return cb(err, []);
    const list = addresses as LookupAddress[];
    const bad = list.find((a) => isForbiddenAddress(a.address));
    if (!list.length || bad) {
      const e = new Error(`Adresse interdite pour ${hostname}`) as NodeJS.ErrnoException;
      e.code = "EFORBIDDEN";
      return cb(e, []);
    }
    if ((options as { all?: boolean }).all) return cb(null, list);
    return cb(null, list[0]!.address, list[0]!.family);
  });
}

function fetchOnce(url: URL, timeoutMs: number): Promise<{ status: number; location?: string; body?: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        lookup: safeLookup as never,
        timeout: timeoutMs,
        headers: { "user-agent": "FormationMcpConnector/1.0", accept: "image/*" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location });
        }
        if (status !== 200) {
          res.resume();
          return resolve({ status });
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > MAX_IMAGE_BYTES) {
          res.destroy();
          return reject(new Error("Image trop lourde (5 Mo maximum)."));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_IMAGE_BYTES) {
            res.destroy();
            reject(new Error("Image trop lourde (5 Mo maximum)."));
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Délai de téléchargement dépassé.")));
    req.on("error", (e: NodeJS.ErrnoException) =>
      reject(e.code === "EFORBIDDEN" ? new Error("Cette adresse n'est pas autorisée (réseau interne).") : new Error(`Téléchargement impossible : ${e.message}`)),
    );
    req.end();
  });
}

/** Télécharge une image https publique (3 redirections https maximum, 10 s par saut). */
export async function fetchImage(rawUrl: string): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("URL invalide.");
  }
  for (let hop = 0; hop <= 3; hop++) {
    if (url.protocol !== "https:") throw new Error("Seules les URL https sont acceptées.");
    if (url.username || url.password) throw new Error("URL avec identifiants refusée.");
    if (url.port && url.port !== "443") throw new Error("Port non autorisé (443 uniquement).");
    if (isIP(url.hostname.replace(/^\[|\]$/g, "")) && isForbiddenAddress(url.hostname.replace(/^\[|\]$/g, ""))) {
      throw new Error("Cette adresse n'est pas autorisée (réseau interne).");
    }
    const res = await fetchOnce(url, 10_000);
    if (res.location) {
      url = new URL(res.location, url);
      continue;
    }
    if (res.status !== 200 || !res.body) throw new Error(`Téléchargement impossible (HTTP ${res.status}).`);
    return res.body;
  }
  throw new Error("Trop de redirections.");
}
