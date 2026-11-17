/**
 * Phase 2 — éditeur : images des supports dans Storage (deck-assets/{courseId}/{lessonId}/…).
 * Règles Storage : admin, images ≤ 10 Mo, png/jpeg/webp/gif/avif (pas de SVG).
 */
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storagePaths } from "@shared/models";
import { storage } from "~/lib/firebase";
import { newId } from "./factory";

export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export class AssetError extends Error {}

export function checkImage(type: string, size: number) {
  if (!IMAGE_TYPES[type]) throw new AssetError("Format d'image non pris en charge (PNG, JPEG, WebP, GIF ou AVIF).");
  if (size >= MAX_IMAGE_BYTES) throw new AssetError("Image trop lourde (10 Mo maximum).");
}

/** Dépose une image et renvoie son chemin Storage (valeur de `src`). */
export async function uploadDeckImage(courseId: string, lessonId: string, data: Blob, type = data.type): Promise<string> {
  checkImage(type, data.size);
  const path = storagePaths.deckAsset(courseId, lessonId, `${newId("img", 12)}.${IMAGE_TYPES[type]}`);
  await uploadBytes(ref(storage(), path), data, { contentType: type, cacheControl: "private, max-age=31536000" });
  return path;
}

/** Image en data URL (export PPTX) : chemin Storage ou URL https. */
export async function imageAsDataUrl(src: string): Promise<string | null> {
  try {
    const url = /^https:\/\//i.test(src) ? src : src.startsWith("deck-assets/") ? await getDownloadURL(ref(storage(), src)) : null;
    if (!url) return null;
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
