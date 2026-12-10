/** Vidéos YouTube des leçons (forfait gratuit : pas d'hébergement vidéo Firebase). */

/** Identifiant YouTube (11 caractères) depuis un lien (watch, youtu.be, shorts, embed, live) ou l'identifiant seul. */
export function parseYoutubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const url = new URL(s);
    const host = url.hostname.replace(/^(www|m|music)\./, "");
    if (host === "youtu.be") return valid(url.pathname.slice(1));
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v) return valid(v);
      const m = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/);
      if (m) return m[1];
    }
  } catch {
    /* pas une URL */
  }
  return null;
}

const valid = (id: string) => (/^[\w-]{11}$/.test(id) ? id : null);

/** Lecteur intégré sans cookies publicitaires (domaine autorisé par la CSP frame-src). */
export const youtubeEmbedUrl = (id: string, start = 0) =>
  `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&playsinline=1${start > 0 ? `&start=${Math.floor(start)}` : ""}`;
