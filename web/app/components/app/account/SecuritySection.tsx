import { multiFactor, TotpMultiFactorGenerator, updatePassword, type MultiFactorInfo, type TotpSecret } from "firebase/auth";
import { Copy, KeyRound, ShieldCheck, ShieldAlert, Smartphone } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BRAND } from "@shared/brand";
import { PasswordInput } from "~/components/auth/PasswordInput";
import { passwordMeetsPolicy, PasswordStrength } from "~/components/auth/PasswordStrength";
import { ReauthDialog } from "~/components/auth/ReauthDialog";
import { TotpCodeInput } from "~/components/auth/TotpCodeInput";
import { Alert, Badge, Button, Card, Field, formatDate } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { hasPasswordProvider, useAuth } from "~/lib/auth";
import { auth } from "~/lib/firebase";
import { AccountSection } from "./Section";

interface ReauthRequest {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  action: () => Promise<void>;
}

type Notice = { tone: "success" | "error" | "info" | "warning"; text: string } | null;

const needsRecentLogin = (err: unknown) => (err as { code?: string })?.code === "auth/requires-recent-login";

export function SecuritySection({ mfaRequired }: { mfaRequired: boolean }) {
  const { user, claims } = useAuth();
  const [reauth, setReauth] = useState<ReauthRequest | null>(null);

  return (
    <AccountSection id="securite" title="Sécurité" description="Protégez votre compte avec un mot de passe robuste et la double authentification.">
      {(mfaRequired || (claims.admin && !claims.mfa)) && (
        <Alert tone="warning" className="flex items-start gap-3 text-base">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            <strong>Double authentification obligatoire.</strong> L'accès à l'administration exige l'activation d'une application d'authentification
            (TOTP). Activez-la ci-dessous, puis déconnectez-vous et reconnectez-vous.
          </span>
        </Alert>
      )}
      {hasPasswordProvider(user) ? (
        <PasswordCard onReauth={setReauth} />
      ) : (
        <Card>
          <div className="flex items-start gap-3">
            <KeyRound className="mt-0.5 size-5 shrink-0 text-ink-400" aria-hidden />
            <p className="text-sm text-ink-600">Vous vous connectez avec Google : votre mot de passe se gère depuis votre compte Google.</p>
          </div>
        </Card>
      )}
      <MfaCard onReauth={setReauth} highlight={mfaRequired} />

      <ReauthDialog
        open={!!reauth}
        onClose={() => setReauth(null)}
        title={reauth?.title}
        description={reauth?.description}
        confirmLabel={reauth?.confirmLabel}
        danger={reauth?.danger}
        onConfirmed={async () => {
          await reauth?.action();
          setReauth(null);
        }}
      />
    </AccountSection>
  );
}

/* ───────────── Mot de passe ───────────── */

function PasswordCard({ onReauth }: { onReauth: (r: ReauthRequest) => void }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (!passwordMeetsPolicy(pw)) return setNotice({ tone: "error", text: "Le nouveau mot de passe ne respecte pas tous les critères." });
    if (pw !== confirm) return setNotice({ tone: "error", text: "Les mots de passe ne correspondent pas." });
    onReauth({
      title: "Confirmez votre identité",
      description: "Saisissez votre mot de passe actuel pour le remplacer.",
      confirmLabel: "Changer le mot de passe",
      action: async () => {
        const u = auth().currentUser;
        if (!u) throw new Error("Session expirée.");
        await updatePassword(u, pw);
        setPw("");
        setConfirm("");
        setNotice({ tone: "success", text: "Votre mot de passe a été modifié." });
      },
    });
  }

  return (
    <Card>
      <h3 className="font-semibold text-ink-900">Changer de mot de passe</h3>
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        <Field label="Nouveau mot de passe" htmlFor="new-pw">
          <PasswordInput id="new-pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-describedby="new-pw-policy" />
        </Field>
        <PasswordStrength password={pw} id="new-pw-policy" />
        <Field label="Confirmation" htmlFor="new-pw-confirm">
          <PasswordInput id="new-pw-confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <div aria-live="polite">{notice && <Alert tone={notice.tone}>{notice.text}</Alert>}</div>
        <Button type="submit" variant="dark">
          Mettre à jour
        </Button>
      </form>
    </Card>
  );
}

/* ───────────── Double authentification (TOTP) ───────────── */

function formatSecret(s: string) {
  return s.replace(/(.{4})/g, "$1 ").trim();
}

function MfaCard({ onReauth, highlight }: { onReauth: (r: ReauthRequest) => void; highlight: boolean }) {
  const { user, refresh } = useAuth();
  const [factors, setFactors] = useState<MultiFactorInfo[]>([]);
  const [secret, setSecret] = useState<TotpSecret | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"start" | "verify" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [copied, setCopied] = useState(false);

  const reload = () => {
    const u = auth().currentUser;
    setFactors(u ? [...multiFactor(u).enrolledFactors] : []);
  };
  useEffect(reload, [user]);

  const totp = factors.filter((f) => f.factorId === TotpMultiFactorGenerator.FACTOR_ID);
  const others = factors.filter((f) => f.factorId !== TotpMultiFactorGenerator.FACTOR_ID);

  async function generate() {
    const u = auth().currentUser;
    if (!u) throw new Error("Session expirée.");
    const session = await multiFactor(u).getSession();
    const s = await TotpMultiFactorGenerator.generateSecret(session);
    const { default: QRCode } = await import("qrcode");
    const dataUrl = await QRCode.toDataURL(s.generateQrCodeUrl(u.email ?? undefined, BRAND.name), { margin: 1, width: 220, errorCorrectionLevel: "M" });
    setSecret(s);
    setQr(dataUrl);
    setCode("");
  }

  async function start() {
    setNotice(null);
    setBusy("start");
    try {
      await generate();
    } catch (err) {
      if (needsRecentLogin(err)) {
        onReauth({
          title: "Confirmez votre identité",
          description: "Pour activer la double authentification, confirmez d'abord votre identité.",
          confirmLabel: "Continuer",
          action: generate,
        });
      } else if ((err as { code?: string })?.code === "auth/unverified-email") {
        setNotice({ tone: "error", text: "Vérifiez d'abord votre adresse email." });
      } else {
        setNotice({ tone: "error", text: errorMessage(err) });
      }
    } finally {
      setBusy(null);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    const u = auth().currentUser;
    if (!secret || !u) return;
    if (code.length !== 6) return setNotice({ tone: "error", text: "Le code comporte 6 chiffres." });
    setNotice(null);
    setBusy("verify");
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, code);
      await multiFactor(u).enroll(assertion, "Application d'authentification");
      setSecret(null);
      setQr(null);
      setCode("");
      reload();
      const c = await refresh().catch(() => null);
      setNotice({
        tone: "success",
        text: c && !c.mfa ? "Double authentification activée. Déconnectez-vous puis reconnectez-vous pour qu'elle soit pleinement prise en compte." : "Double authentification activée.",
      });
    } catch (err) {
      const c = (err as { code?: string })?.code;
      if (c === "auth/invalid-verification-code" || c === "auth/invalid-totp-code") setNotice({ tone: "error", text: "Code incorrect. Vérifiez l'heure de votre téléphone et saisissez le code actuel." });
      else if (needsRecentLogin(err) || c === "auth/invalid-multi-factor-session" || c === "auth/missing-multi-factor-session") {
        setSecret(null);
        setQr(null);
        setNotice({ tone: "error", text: "La session d'activation a expiré. Recommencez l'activation." });
      } else setNotice({ tone: "error", text: errorMessage(err) });
      setCode("");
    } finally {
      setBusy(null);
    }
  }

  function remove(f: MultiFactorInfo) {
    setNotice(null);
    onReauth({
      title: "Désactiver la double authentification",
      description: "Votre compte sera moins protégé. Confirmez votre identité pour continuer.",
      confirmLabel: "Désactiver",
      danger: true,
      action: async () => {
        const u = auth().currentUser;
        if (!u) throw new Error("Session expirée.");
        await multiFactor(u).unenroll(f);
        reload();
        await refresh().catch(() => {});
        setNotice({ tone: "info", text: "Double authentification désactivée." });
      },
    });
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret.secretKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* copie non autorisée : la clé reste lisible à l'écran */
    }
  }

  return (
    <Card className={highlight && totp.length === 0 ? "ring-2 ring-amber-300" : undefined}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-ink-900">
            <Smartphone className="size-4 text-ink-500" aria-hidden />
            Double authentification
          </h3>
          <p className="mt-1 text-sm text-ink-600">Un code à 6 chiffres généré par une application (Google Authenticator, Microsoft Authenticator, 1Password…) vous sera demandé à chaque connexion.</p>
        </div>
        {totp.length > 0 ? (
          <Badge tone="brand">
            <ShieldCheck className="size-3.5" aria-hidden /> Activée
          </Badge>
        ) : (
          <Badge>Désactivée</Badge>
        )}
      </div>

      {factors.length > 0 && (
        <ul className="mt-4 divide-y divide-ink-100 rounded-xl ring-1 ring-ink-100">
          {[...totp, ...others].map((f) => (
            <li key={f.uid} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <ShieldCheck className="size-4 text-brand-600" aria-hidden />
              <span className="flex-1">
                <span className="font-medium text-ink-900">{f.displayName || "Application d'authentification"}</span>
                <span className="block text-xs text-ink-500">Ajoutée le {formatDate(new Date(f.enrollmentTime))}</span>
              </span>
              <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => remove(f)}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4" aria-live="polite">
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      </div>

      {secret && qr ? (
        <form onSubmit={verify} className="mt-5 space-y-5 rounded-xl bg-ink-50 p-5" noValidate>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-700">
            <li>Scannez ce QR code avec votre application d'authentification.</li>
            <li>Saisissez le code à 6 chiffres qu'elle affiche.</li>
          </ol>
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <img src={qr} alt="QR code de configuration de l'application d'authentification" width={180} height={180} className="rounded-lg bg-white p-2 ring-1 ring-ink-100" />
            <div className="min-w-0 text-sm">
              <p className="text-ink-600">Impossible de scanner ? Saisissez cette clé :</p>
              <p className="mt-1 font-mono text-sm break-all text-ink-900 select-all">{formatSecret(secret.secretKey)}</p>
              <button type="button" onClick={copySecret} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
                <Copy className="size-3.5" aria-hidden />
                {copied ? "Copiée" : "Copier la clé"}
              </button>
            </div>
          </div>
          <Field label="Code de vérification" htmlFor="mfa-code">
            <TotpCodeInput id="mfa-code" value={code} onChange={setCode} className="max-w-48 text-center font-mono text-xl tracking-[0.4em]" autoFocus />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={busy === "verify"}>
              Activer
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setSecret(null);
                setQr(null);
                setCode("");
              }}
            >
              Annuler
            </Button>
          </div>
        </form>
      ) : (
        totp.length === 0 && (
          <Button className="mt-4" onClick={start} loading={busy === "start"}>
            Activer la double authentification
          </Button>
        )
      )}
    </Card>
  );
}
