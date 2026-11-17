/**
 * Cache des profils publics (profiles/{uid}) : une seule lecture par auteur et par session,
 * partagée entre tous les composants — évite N écouteurs temps réel sur un fil.
 */
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import type { PublicProfile } from "@shared/models";
import { paths } from "@shared/models";
import { db } from "~/lib/firebase";

const cache = new Map<string, PublicProfile | null>();
const inflight = new Map<string, Promise<PublicProfile | null>>();

function loadProfile(uid: string): Promise<PublicProfile | null> {
  const existing = inflight.get(uid);
  if (existing) return existing;
  const p = getDoc(doc(db(), paths.profile(uid)))
    .then((snap) => (snap.exists() ? (snap.data() as PublicProfile) : null))
    .catch(() => null)
    .then((profile) => {
      cache.set(uid, profile);
      return profile;
    });
  inflight.set(uid, p);
  return p;
}

/** Profils des auteurs donnés (uid → profil, null si inexistant, absent tant que non chargé). */
export function useProfiles(uids: readonly string[]): Record<string, PublicProfile | null> {
  const key = [...new Set(uids)].sort().join(",");
  const [profiles, setProfiles] = useState<Record<string, PublicProfile | null>>(() => snapshot(key));

  useEffect(() => {
    let alive = true;
    const ids = key ? key.split(",") : [];
    setProfiles(snapshot(key));
    const missing = ids.filter((id) => !cache.has(id));
    if (missing.length) {
      Promise.all(missing.map(loadProfile)).then(() => {
        if (alive) setProfiles(snapshot(key));
      });
    }
    return () => {
      alive = false;
    };
  }, [key]);

  return profiles;
}

function snapshot(key: string): Record<string, PublicProfile | null> {
  const out: Record<string, PublicProfile | null> = {};
  if (!key) return out;
  for (const id of key.split(",")) if (cache.has(id)) out[id] = cache.get(id) ?? null;
  return out;
}
