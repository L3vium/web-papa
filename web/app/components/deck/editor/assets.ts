/**
 * Phase 2 — éditeur : images des supports.
 *
 * Forfait gratuit (pas de Cloud Storage) : chaque image est recompressée dans le navigateur (WebP, 1920 px max)
 * puis enregistrée dans Firestore, courses/{c}/decks/{l}/assets/{id} = { data: data URL, type } (≤ 900 Ko,
 * sous la limite de 1 Mo d'un document). La valeur de `src` est alors « fs:<chemin du document> ».
 * Les anciens chemins Storage (deck-assets/…) restent lisibles.
 */
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref } from "firebase/storage";
import { paths } from "@shared/models";
import { db, storage } from "~/lib/firebase";
import { FS_ASSET_PREFIX, isFsAsset, readFsAsset } from "../fs-assets";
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

const MAX_ASSET_CHARS = 900_000;

/** Recompresse une image en WebP (largeur/hauteur ≤ maxSide) jusqu'à tenir dans un document Firestore. */
async function compressImage(data: Blob): Promise<string> {
  const bitmap = await createImageBitmap(data);
  try {
    for (const [maxSide, quality] of [[1920, 0.85], [1600, 0.78], [1280, 0.7], [1024, 0.6], [800, 0.5]] as const) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/webp", quality);
      if (url.length <= MAX_ASSET_CHARS) return url;
    }
  } finally {
    bitmap.close();
  }
  throw new AssetError("Image trop détaillée pour être enregistrée, même compressée : réduisez-la.");
}

/** Enregistre une image (compressée) et renvoie la valeur de `src` : « fs:courses/…/assets/… ». */
export async function uploadDeckImage(courseId: string, lessonId: string, data: Blob, type = data.type): Promise<string> {
  checkImage(type, data.size);
  const url = await compressImage(data);
  const path = paths.deckAsset(courseId, lessonId, newId("img", 12));
  await setDoc(doc(db(), path), { data: url, type: "image/webp", createdAt: serverTimestamp() });
  return FS_ASSET_PREFIX + path;
}


/** Image en data URL (export PPTX) : chemin Storage ou URL https. */
export async function imageAsDataUrl(src: string): Promise<string | null> {
  try {
    if (isFsAsset(src)) return await readFsAsset(src);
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
