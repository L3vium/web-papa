import { FunctionsError } from "firebase/functions";
import { LIMITS } from "@shared/constants";
import { errorMessage } from "~/lib/api";

export type PlayerError = { title: string; message: string; retry: boolean };

/** Traduit une erreur de getPlayback en message affichable. */
export function playbackError(err: unknown): PlayerError {
  const code = err instanceof FunctionsError ? err.code : (err as { code?: string })?.code;
  switch (code) {
    case "functions/resource-exhausted":
      return {
        title: "Lecture momentanément impossible",
        message: `${errorMessage(err)} Rappel : vous pouvez regarder les vidéos sur ${LIMITS.maxConcurrentDevices} appareils au maximum. Arrêtez la lecture sur un autre appareil puis réessayez.`,
        retry: true,
      };
    case "functions/permission-denied":
      return { title: "Accès refusé", message: "Vous n'avez pas accès à cette vidéo.", retry: false };
    case "functions/unauthenticated":
      return { title: "Session expirée", message: "Reconnectez-vous pour regarder cette vidéo.", retry: false };
    case "functions/not-found":
    case "functions/failed-precondition":
      return { title: "Vidéo indisponible", message: errorMessage(err), retry: false };
    case "functions/unavailable":
    case "functions/deadline-exceeded":
    case "functions/internal":
      return { title: "Problème de connexion", message: "Impossible de joindre le serveur vidéo. Vérifiez votre connexion.", retry: true };
    default:
      return { title: "Lecture impossible", message: errorMessage(err), retry: true };
  }
}

export const isConnectionError = (e: PlayerError) => e.title === "Problème de connexion";
