/**
 * Phase 6 — DRM : configuration à l'exécution (paramètres Firebase → adaptateur du fournisseur).
 * Les fonctions qui lisent les secrets doivent les déclarer : `secrets: drmSecretsForDeploy()`.
 */
import { DRM_PROVIDER_LABELS, DRM_PROVIDERS, type DrmProviderId } from "@shared/drm";
import type { SecretParam } from "firebase-functions/params";
import {
  DRM_AXINOM_COM_KEY,
  DRM_AXINOM_COM_KEY_ID,
  DRM_AXINOM_FAIRPLAY_URL,
  DRM_AXINOM_FPS_CERT_URL,
  DRM_AXINOM_PLAYREADY_URL,
  DRM_AXINOM_WIDEVINE_URL,
  DRM_DOVERUNNER_ACCESS_KEY,
  DRM_DOVERUNNER_FPS_CERT_URL,
  DRM_DOVERUNNER_LICENSE_URL,
  DRM_DOVERUNNER_SITE_ID,
  DRM_DOVERUNNER_SITE_KEY,
  DRM_EZDRM_ACCOUNT_ID,
  DRM_PROVIDER,
  DRM_REQUIRE_HARDWARE,
  DRM_REQUIRE_HDCP,
} from "../params";
import { axinom, type AxinomConfig } from "./axinom";
import { doveRunner, type DoveRunnerConfig } from "./doverunner";
import type { DrmLicenseContext, DrmLicenseServers } from "./types";

/** Validité d'une licence (non persistante) : couvre une leçon de 45 min lue à 0,5×, avec marge. */
export const DRM_LICENSE_DURATION_SEC = 4 * 3600;

/** Lit un secret sans lever d'erreur s'il n'est pas déclaré/défini (renvoie ""). */
function secretValue(s: SecretParam): string {
  try {
    return s.value() ?? "";
  } catch {
    return "";
  }
}

export function configuredProvider(): DrmProviderId {
  const v = DRM_PROVIDER.value().trim().toLowerCase();
  return (DRM_PROVIDERS as readonly string[]).includes(v) ? (v as DrmProviderId) : "none";
}

interface Resolved {
  missing(opts: { secrets: boolean }): string[];
  hosts(): string[];
  licenseServers(ctx: DrmLicenseContext): DrmLicenseServers;
}

function resolveAdapter(provider: DrmProviderId): Resolved | null {
  switch (provider) {
    case "doverunner": {
      const cfg = (): DoveRunnerConfig => ({
        siteId: DRM_DOVERUNNER_SITE_ID.value(),
        siteKey: secretValue(DRM_DOVERUNNER_SITE_KEY),
        accessKey: secretValue(DRM_DOVERUNNER_ACCESS_KEY),
        licenseUrl: DRM_DOVERUNNER_LICENSE_URL.value(),
        fpsCertUrl: DRM_DOVERUNNER_FPS_CERT_URL.value(),
      });
      return {
        missing: (o) => doveRunner.missing(cfg(), o),
        hosts: () => doveRunner.hosts(cfg()),
        licenseServers: (ctx) => doveRunner.licenseServers(cfg(), ctx),
      };
    }
    case "axinom": {
      const cfg = (): AxinomConfig => ({
        comKeyId: DRM_AXINOM_COM_KEY_ID.value(),
        comKey: secretValue(DRM_AXINOM_COM_KEY),
        widevineUrl: DRM_AXINOM_WIDEVINE_URL.value(),
        playreadyUrl: DRM_AXINOM_PLAYREADY_URL.value(),
        fairplayUrl: DRM_AXINOM_FAIRPLAY_URL.value(),
        fpsCertUrl: DRM_AXINOM_FPS_CERT_URL.value(),
      });
      return {
        missing: (o) => axinom.missing(cfg(), o),
        hosts: () => axinom.hosts(cfg()),
        licenseServers: (ctx) => axinom.licenseServers(cfg(), ctx),
      };
    }
    case "ezdrm":
      return {
        missing: () => [
          "Adaptateur EZDRM non implémenté : EZDRM authentifie les licences par un rappel vers votre serveur (« Auth URL »). Utilisez doverunner ou axinom.",
          ...(DRM_EZDRM_ACCOUNT_ID.value().trim() ? [] : ["DRM_EZDRM_ACCOUNT_ID"]),
        ],
        hosts: () => ["https://widevine-dash.ezdrm.com", "https://playready.ezdrm.com", "https://fps.ezdrm.com"],
        licenseServers: () => {
          throw new Error("EZDRM non pris en charge");
        },
      };
    default:
      return null;
  }
}

export interface DrmRuntime {
  provider: DrmProviderId;
  providerLabel: string;
  requireHardware: boolean;
  requireHdcp: boolean;
  /** Problèmes de configuration (incluant les secrets si `secrets: true`). */
  missing: string[];
  /** Fournisseur choisi et configuré (selon `secrets`). */
  ready: boolean;
  hosts: string[];
  licenseServers(ctx: DrmLicenseContext): DrmLicenseServers;
}

/**
 * `secrets: true` uniquement dans les fonctions qui déclarent drmSecretsForDeploy() (getPlayback, adminDrmStatus).
 * L'encodage (`secrets: false`) n'a pas besoin des secrets : les clés de contenu sont générées par nos soins.
 */
export function drmRuntime(opts: { secrets: boolean }): DrmRuntime {
  const provider = configuredProvider();
  const adapter = resolveAdapter(provider);
  const missing = adapter ? adapter.missing(opts) : [];
  return {
    provider,
    providerLabel: DRM_PROVIDER_LABELS[provider],
    requireHardware: DRM_REQUIRE_HARDWARE.value().trim().toLowerCase() === "true",
    requireHdcp: DRM_REQUIRE_HDCP.value().trim().toLowerCase() === "true",
    missing,
    ready: !!adapter && missing.length === 0,
    hosts: adapter?.hosts() ?? [],
    licenseServers: (ctx) => {
      if (!adapter || missing.length) throw new Error("DRM non configuré");
      return adapter.licenseServers(ctx);
    },
  };
}
