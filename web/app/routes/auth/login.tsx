import type { MultiFactorInfo, MultiFactorResolver } from "firebase/auth";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { AuthCard, GOOGLE_SIGNIN, OrDivider } from "~/components/auth/AuthCard";
import { GoogleButton } from "~/components/auth/GoogleButton";
import { PasswordInput } from "~/components/auth/PasswordInput";
import { TotpCodeInput } from "~/components/auth/TotpCodeInput";
import { Alert, Button, Field, Input } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { resolveTotp, safeRedirect, signInWithEmail, signInWithGoogle, totpChallengeFrom, useAuth } from "~/lib/auth";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Connexion",
    description: "Connectez-vous à votre espace de formation pour reprendre vos cours, quiz et échanges sur le forum.",
    path: "/connexion",
    noindex: true,
  });

/** Message volontairement générique : ne révèle jamais si un compte existe. */
function loginError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (["auth/invalid-credential", "auth/invalid-login-credentials", "auth/wrong-password", "auth/user-not-found", "auth/user-disabled", "auth/invalid-email"].includes(code)) {
    return "Email ou mot de passe incorrect.";
  }
  if (code === "auth/invalid-verification-code" || code === "auth/invalid-totp-code") return "Code incorrect ou expiré. Utilisez le code affiché actuellement.";
  if (code === "auth/popup-blocked") return "La fenêtre Google a été bloquée par votre navigateur. Autorisez les fenêtres pop-up puis réessayez.";
  if (code === "auth/account-exists-with-different-credential") return "Connectez-vous avec la méthode utilisée lors de votre inscription.";
  if (code === "auth/cancelled-popup-request") return "";
  return errorMessage(err);
}

export default function Login() {
  const { user, claims, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const suite = safeRedirect(params.get("suite"));
  const justVerified = params.get("verifie") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfa, setMfa] = useState<{ resolver: MultiFactorResolver; hint: MultiFactorInfo } | null>(null);
  const [busy, setBusy] = useState<"email" | "google" | "code" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errId = useId();
  const redirecting = useRef(false);

  // Redirection dès qu'une session existe (déjà connecté, ou connexion qui vient d'aboutir).
  useEffect(() => {
    if (loading || !user || redirecting.current) return;
    redirecting.current = true;
    (async () => {
      let verified = user.emailVerified;
      let banned = claims.banned;
      if (!verified && justVerified) {
        // Arrivée depuis le lien de vérification : l'état local de l'utilisateur est périmé.
        try {
          const c = await refresh();
          verified = user.emailVerified;
          banned = c.banned;
        } catch {
          /* on retombe sur /verifier-email */
        }
      }
      if (banned) navigate("/compte-suspendu", { replace: true });
      else if (!verified) navigate("/verifier-email", { replace: true });
      else navigate(suite, { replace: true });
    })();
  }, [loading, user, claims.banned, justVerified, refresh, navigate, suite]);

  async function run(kind: "email" | "google", fn: () => Promise<unknown>) {
    setError(null);
    setBusy(kind);
    try {
      await fn();
      // La redirection est assurée par l'effet ci-dessus (onIdTokenChanged).
    } catch (err) {
      const challenge = totpChallengeFrom(err);
      if (challenge) {
        if (!challenge.hint) setError("Votre second facteur d'authentification n'est pas pris en charge. Contactez le support.");
        else setMfa({ resolver: challenge.resolver, hint: challenge.hint });
      } else {
        const msg = loginError(err);
        if (msg) setError(msg);
      }
    } finally {
      setBusy(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Saisissez votre email et votre mot de passe.");
      return;
    }
    void run("email", () => signInWithEmail(email, password));
  }

  async function onSubmitCode(e: FormEvent) {
    e.preventDefault();
    if (!mfa) return;
    if (code.length !== 6) {
      setError("Le code comporte 6 chiffres.");
      return;
    }
    setError(null);
    setBusy("code");
    try {
      await resolveTotp(mfa.resolver, mfa.hint, code);
    } catch (err) {
      const c = (err as { code?: string })?.code;
      if (c === "auth/multi-factor-auth-required" || c === "auth/missing-multi-factor-session" || c === "auth/invalid-multi-factor-session") {
        setMfa(null);
        setError("La session a expiré. Reconnectez-vous.");
      } else {
        setError(loginError(err));
      }
      setCode("");
    } finally {
      setBusy(null);
    }
  }

  if (mfa) {
    return (
      <AuthCard title="Vérification en deux étapes" subtitle="Saisissez le code à 6 chiffres affiché dans votre application d'authentification.">
        <form onSubmit={onSubmitCode} className="space-y-5" noValidate>
          {error && (
            <Alert tone="error">
              <span id={errId}>{error}</span>
            </Alert>
          )}
          <Field label={`Code (${mfa.hint.displayName || "application d'authentification"})`} htmlFor="totp">
            <TotpCodeInput id="totp" value={code} onChange={setCode} autoFocus aria-describedby={error ? errId : undefined} />
          </Field>
          <Button type="submit" className="w-full" loading={busy === "code"}>
            Valider
          </Button>
          <button
            type="button"
            className="w-full text-center text-sm text-ink-600 underline-offset-2 hover:underline"
            onClick={() => {
              setMfa(null);
              setCode("");
              setError(null);
            }}
          >
            Retour
          </button>
        </form>
      </AuthCard>
    );
  }

  const signupHref = params.get("suite") ? `/inscription?suite=${encodeURIComponent(suite)}` : "/inscription";

  return (
    <AuthCard
      title="Connexion"
      subtitle="Heureux de vous revoir. Reprenez votre formation là où vous l'avez laissée."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link to={signupHref} className="font-semibold text-brand-700 hover:underline">
            Créer un compte
          </Link>
        </>
      }
    >
      {justVerified && (
        <Alert tone="success" className="mb-5">
          Votre adresse email est vérifiée. Connectez-vous pour accéder à votre espace.
        </Alert>
      )}
      {error && (
        <Alert tone="error" className="mb-5">
          <span id={errId}>{error}</span>
        </Alert>
      )}

      {GOOGLE_SIGNIN && (
        <>
          <GoogleButton onClick={() => run("google", signInWithGoogle)} loading={busy === "google"} disabled={busy !== null} />
          <OrDivider />
        </>
      )}

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Adresse email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={error ? errId : undefined}
          />
        </Field>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className="block text-sm font-medium text-ink-800">
              Mot de passe
            </label>
            <Link to="/mot-de-passe-oublie" className="text-sm font-medium text-brand-700 hover:underline">
              Mot de passe oublié ?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? errId : undefined}
          />
        </div>
        <Button type="submit" className="w-full" loading={busy === "email"} disabled={busy !== null}>
          Se connecter
        </Button>
      </form>
    </AuthCard>
  );
}
