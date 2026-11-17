/**
 * Ré-authentification avant une action sensible (changement de mot de passe, MFA, suppression du compte).
 * Gère mot de passe et/ou Google, puis le second facteur TOTP si le compte en possède un.
 */
import type { MultiFactorInfo, MultiFactorResolver } from "firebase/auth";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Dialog } from "~/components/app/Dialog";
import { Alert, Button, Field } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { hasGoogleProvider, hasPasswordProvider, reauthWithGoogle, reauthWithPassword, resolveTotp, totpChallengeFrom, useAuth } from "~/lib/auth";
import { GoogleButton } from "./GoogleButton";
import { PasswordInput } from "./PasswordInput";
import { TotpCodeInput } from "./TotpCodeInput";

interface ReauthDialogProps {
  open: boolean;
  onClose: () => void;
  /** Exécutée une fois l'identité confirmée. Ses erreurs sont affichées dans la boîte de dialogue. */
  onConfirmed: () => Promise<void>;
  title?: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}

function reauthError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") return "Mot de passe incorrect.";
  if (code === "auth/user-mismatch") return "Ce compte Google ne correspond pas au compte connecté.";
  if (code === "auth/invalid-verification-code" || code === "auth/invalid-totp-code") return "Code incorrect ou expiré. Réessayez avec le code affiché actuellement.";
  return errorMessage(err);
}

export function ReauthDialog({ open, onClose, onConfirmed, title = "Confirmez votre identité", description, confirmLabel = "Confirmer", danger }: ReauthDialogProps) {
  const { user } = useAuth();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfa, setMfa] = useState<{ resolver: MultiFactorResolver; hint: MultiFactorInfo } | null>(null);
  const [busy, setBusy] = useState<"password" | "google" | "code" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errId = useId();

  useEffect(() => {
    if (!open) {
      setPassword("");
      setCode("");
      setMfa(null);
      setError(null);
      setBusy(null);
    }
  }, [open]);

  const withPassword = hasPasswordProvider(user);
  const withGoogle = hasGoogleProvider(user);

  async function finish() {
    await onConfirmed();
  }

  async function attempt(kind: "password" | "google", fn: () => Promise<unknown>) {
    setError(null);
    setBusy(kind);
    try {
      try {
        await fn();
      } catch (err) {
        const challenge = totpChallengeFrom(err);
        if (!challenge) throw err;
        if (!challenge.hint) {
          setError("Votre second facteur n'est pas pris en charge ici. Contactez le support.");
          return;
        }
        setMfa({ resolver: challenge.resolver, hint: challenge.hint });
        return;
      }
      await finish();
    } catch (err) {
      setError(reauthError(err));
    } finally {
      setBusy(null);
    }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    if (!password) return setError("Saisissez votre mot de passe.");
    await attempt("password", () => reauthWithPassword(password));
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    if (!mfa) return;
    if (code.length !== 6) return setError("Le code comporte 6 chiffres.");
    setError(null);
    setBusy("code");
    try {
      await resolveTotp(mfa.resolver, mfa.hint, code);
      await finish();
    } catch (err) {
      setError(reauthError(err));
      setCode("");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} description={description} busy={busy !== null} size="sm">
      {error && (
        <Alert tone="error" className="mb-4">
          <span id={errId}>{error}</span>
        </Alert>
      )}
      {mfa ? (
        <form onSubmit={submitCode} className="space-y-4" noValidate>
          <Field label="Code de votre application d'authentification" htmlFor="reauth-code" hint="Ouvrez votre application (Google Authenticator, 1Password…) et saisissez le code à 6 chiffres.">
            <TotpCodeInput id="reauth-code" value={code} onChange={setCode} autoFocus aria-describedby={error ? errId : undefined} />
          </Field>
          <Button type="submit" variant={danger ? "danger" : "primary"} className="w-full" loading={busy === "code"}>
            {confirmLabel}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          {withPassword && (
            <form onSubmit={submitPassword} className="space-y-4" noValidate>
              <Field label="Mot de passe actuel" htmlFor="reauth-password">
                <PasswordInput
                  id="reauth-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  aria-describedby={error ? errId : undefined}
                />
              </Field>
              <Button type="submit" variant={danger ? "danger" : "primary"} className="w-full" loading={busy === "password"} disabled={busy !== null}>
                {confirmLabel}
              </Button>
            </form>
          )}
          {withPassword && withGoogle && <p className="text-center text-xs uppercase tracking-wider text-ink-400">ou</p>}
          {withGoogle && (
            <GoogleButton
              label="Confirmer avec Google"
              loading={busy === "google"}
              disabled={busy !== null}
              onClick={() => attempt("google", () => reauthWithGoogle())}
            />
          )}
          {!withPassword && !withGoogle && <Alert tone="warning">Méthode de connexion non prise en charge pour cette action.</Alert>}
        </div>
      )}
    </Dialog>
  );
}
