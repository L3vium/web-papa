/**
 * Images de supports stockées dans Firestore (forfait gratuit, sans Cloud Storage) : `src` = « fs:<chemin> »,
 * document { data: data URL WebP, type }. Écriture : editor/assets.ts (uploadDeckImage).
 */
import { doc, getDoc } from "firebase/firestore";
import { db } from "~/lib/firebase";

export const FS_ASSET_PREFIX = "fs:";

const assetCache = new Map<string, Promise<string>>();

/** Data URL d'une image stockée dans Firestore (« fs:… »), mise en cache. */
export function readFsAsset(src: string): Promise<string> {
  const path = src.slice(FS_ASSET_PREFIX.length);
  let p = assetCache.get(path);
  if (!p) {
    p = getDoc(doc(db(), path)).then((s) => {
      const d = s.data()?.data;
      if (typeof d !== "string" || !d.startsWith("data:image/")) throw new Error("Image introuvable");
      return d;
    });
    assetCache.set(path, p);
    p.catch(() => assetCache.delete(path));
  }
  return p;
}

/** Chemin d'image Firestore valide (pas de remontée, sous courses/…/decks/…/assets/). */
export const isFsAsset = (src: string) => /^fs:courses\/[\w-]+\/decks\/[\w-]+\/assets\/[\w-]+$/.test(src);
