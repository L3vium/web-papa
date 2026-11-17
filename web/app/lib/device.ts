/**
 * Identifiant d'appareil stable (anti-partage de compte côté serveur de clés vidéo).
 * UUID aléatoire, sans aucune empreinte matérielle : persisté en localStorage,
 * repli sessionStorage puis mémoire si le stockage est bloqué (navigation privée, cookies refusés…).
 */
const KEY = "fc.deviceId";
let memoryId: string | null = null;

function randomId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const isValid = (v: string | null): v is string => !!v && /^[A-Za-z0-9-]{8,64}$/.test(v);

function fromStorage(get: () => Storage): string | null {
  try {
    const store = get();
    const existing = store.getItem(KEY);
    if (isValid(existing)) return existing;
    const id = randomId();
    store.setItem(KEY, id);
    // Relecture : certains navigateurs acceptent setItem sans rien persister.
    return store.getItem(KEY) === id ? id : null;
  } catch {
    return null;
  }
}

export function getDeviceId(): string {
  if (typeof window === "undefined") throw new Error("getDeviceId() n'est disponible que dans le navigateur.");
  return (
    fromStorage(() => window.localStorage) ??
    fromStorage(() => window.sessionStorage) ??
    (memoryId ??= randomId())
  );
}
