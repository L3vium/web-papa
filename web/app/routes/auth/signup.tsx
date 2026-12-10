import { getAdditionalUserInfo } from "firebase/auth";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { LIMITS } from "@shared/constants";
import { AuthCard, GOOGLE_SIGNIN, OrDivider } from "~/components/auth/AuthCard";
import { GoogleButton } from "~/components/auth/GoogleButton";
import { PasswordInput } from "~/components/auth/PasswordInput";
import { passwordMeetsPolicy, PasswordStrength } from "~/components/auth/PasswordStrength";
import { Alert, Button, Checkbox, Field, Input } from "~/components/ui";
import { callFn, errorMessage } from "~/lib/api";
import { safeRedirect, signInWithGoogle, signUpWithEmail, totpChallengeFrom, useAuth } from "~/lib/auth";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Créer un compte",
    description: "Créez votre compte pour accéder aux formations, quiz et au forum de la communauté finance.",
    path: "/inscription",
    noindex: true,
  });

type Errors = Partial<Record<"displayName" | "email" | "password" | "confirm" | "terms", string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validate(v: { displayName: string; email: string; password: string; confirm: string; terms: boolean }): Errors {
  const e: Errors = {};
  const name = v.displayName.trim();
  if (name.length < LIMITS.displayName.min || name.length > LIMITS.displayName.max)
    e.displayName = `Entre ${LIMITS.displayName.min} et ${LIMITS.displayName.max} caractères.`;
  if (!EMAIL_RE.test(v.email.trim())) e.email = "Adresse email invalide.";
  if (!passwordMeetsPolicy(v.password)) e.password = "Le mot de passe ne respecte pas tous les critères ci-dessous.";
  if (!v.confirm) e.confirm = "Confirmez votre mot de passe.";
  else if (v.confirm !== v.password) e.confirm = "Les mots de passe ne correspondent pas.";
  if (!v.terms) e.terms = "Vous devez accepter les CGV et la politique de confidentialité.";
  return e;
}

const ORDER: (keyof Errors)[] = ["displayName", "email", "password", "confirm", "terms"];

export default function Signup() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const suite = safeRedirect(params.get("suite"));

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const busyRef = useRef(false);

  // Déjà connecté en arrivant sur la page → pas d'inscription.
  useEffect(() => {
    if (loading || !user || busyRef.current) return;
    navigate(user.emailVerified ? suite : "/verifier-email", { replace: true });
  }, [loading, user, navigate, suite]);

  function focusFirst(errs: Errors) {
    const first = ORDER.find((k) => errs[k]);
    const el = first ? document.getElementById(`signup-${first}`) : null;
    (el instanceof HTMLInputElement ? el : el?.querySelector("input"))?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const errs = validate({ displayName, email, password, confirm, terms });
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirst(errs);

    busyRef.current = true;
    setBusy("email");
    try {
      await signUpWithEmail(email, password, displayName);
      try {
        await callFn("updateProfile", { displayName: displayName.trim() });
      } catch {
        /* non bloquant : le profil public sera complété plus tard depuis « Mon compte » */
      }
      navigate("/verifier-email", { replace: true });
    } catch (err) {
      busyRef.current = false;
      setFormError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function onGoogle() {
    setFormError(null);
    if (!terms) {
      const errs: Errors = { terms: "Vous devez accepter les CGV et la politique de confidentialité." };
      setErrors(errs);
      return focusFirst(errs);
    }
    busyRef.current = true;
    setBusy("google");
    try {
      const cred = await signInWithGoogle();
      if (getAdditionalUserInfo(cred)?.isNewUser) {
        const name = (cred.user.displayName ?? "").trim().slice(0, LIMITS.displayName.max);
        if (name.length >= LIMITS.displayName.min) {
          try {
            await callFn("updateProfile", { displayName: name });
          } catch {
            /* non bloquant */
          }
        }
      }
      navigate(cred.user.emailVerified ? suite : "/verifier-email", { replace: true });
    } catch (err) {
      busyRef.current = false;
      if (totpChallengeFrom(err)) {
        setFormError("Ce compte existe déjà et est protégé par la double authentification. Connectez-vous depuis la page de connexion.");
      } else {
        const code = (err as { code?: string })?.code;
        if (code !== "auth/cancelled-popup-request") setFormError(errorMessage(err));
      }
    } finally {
      setBusy(null);
    }
  }

  const describe = (k: keyof Errors) => (errors[k] ? `signup-${k}-error` : undefined);

  return (
    <AuthCard
      title="Créer votre compte"
      subtitle="Rejoignez la communauté et commencez à vous former aux métiers de la finance."
      footer={
        <>
          Déjà inscrit ?{" "}
          <Link to={params.get("suite") ? `/connexion?suite=${encodeURIComponent(suite)}` : "/connexion"} className="font-semibold text-brand-700 hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      {formError && (
        <Alert tone="error" className="mb-5">
          {formError}
        </Alert>
      )}

      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Prénom ou pseudo" htmlFor="signup-displayName" error={errors.displayName} hint="Affiché publiquement sur le forum.">
          <Input
            id="signup-displayName"
            autoComplete="nickname"
            maxLength={LIMITS.displayName.max}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={!!errors.displayName}
            aria-describedby={describe("displayName")}
          />
        </Field>
        <Field label="Adresse email" htmlFor="signup-email" error={errors.email}>
          <Input
            id="signup-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
          />
        </Field>
        <Field label="Mot de passe" htmlFor="signup-password" error={errors.password}>
          <PasswordInput
            id="signup-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password}
            aria-describedby="signup-password-policy"
          />
        </Field>
        <PasswordStrength password={password} id="signup-password-policy" />
        <Field label="Confirmation du mot de passe" htmlFor="signup-confirm" error={errors.confirm}>
          <PasswordInput
            id="signup-confirm"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={!!errors.confirm}
          />
        </Field>
        <div className="space-y-1.5" id="signup-terms">
          <Checkbox
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            aria-invalid={!!errors.terms}
            label={
              <>
                J'accepte les{" "}
                <Link to="/cgv" target="_blank" className="font-medium text-brand-700 underline underline-offset-2">
                  conditions générales de vente
                </Link>{" "}
                et la{" "}
                <Link to="/confidentialite" target="_blank" className="font-medium text-brand-700 underline underline-offset-2">
                  politique de confidentialité
                </Link>
                .
              </>
            }
          />
          {errors.terms && (
            <p className="text-sm text-red-600" role="alert">
              {errors.terms}
            </p>
          )}
        </div>
        <Button type="submit" className="w-full" loading={busy === "email"} disabled={busy !== null}>
          Créer mon compte
        </Button>
      </form>

      {GOOGLE_SIGNIN && (
        <>
          <OrDivider />
          <GoogleButton label="S'inscrire avec Google" onClick={onGoogle} loading={busy === "google"} disabled={busy !== null} />
          <p className="mt-4 text-center text-xs text-ink-500">L'inscription avec Google vaut acceptation des CGV et de la politique de confidentialité (case ci-dessus).</p>
        </>
      )}
    </AuthCard>
  );
}
