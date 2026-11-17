import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { AuthCard } from "~/components/auth/AuthCard";
import { Alert, Button, Field, Input } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { requestPasswordReset } from "~/lib/auth";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({
    title: "Mot de passe oublié",
    description: "Recevez un lien sécurisé pour réinitialiser votre mot de passe.",
    path: "/mot-de-passe-oublie",
    noindex: true,
  });

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Adresse email invalide.");
      return;
    }
    setBusy(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard title="Vérifiez votre boîte mail">
        <div className="flex flex-col items-center text-center" role="status">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <MailCheck className="size-7" aria-hidden />
          </span>
          <p className="mt-4 text-ink-700">
            Si un compte existe pour cette adresse, vous allez recevoir un email contenant un lien pour choisir un nouveau mot de passe.
          </p>
          <p className="mt-3 text-sm text-ink-500">Pensez à vérifier vos courriers indésirables. Le lien expire au bout d'une heure.</p>
          <Link to="/connexion" className="mt-6 font-semibold text-brand-700 hover:underline">
            Retour à la connexion
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Mot de passe oublié"
      subtitle="Indiquez votre adresse email : nous vous enverrons un lien pour réinitialiser votre mot de passe."
      footer={
        <Link to="/connexion" className="font-semibold text-brand-700 hover:underline">
          Retour à la connexion
        </Link>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Adresse email" htmlFor="email">
          <Input id="email" type="email" inputMode="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" className="w-full" loading={busy}>
          Envoyer le lien
        </Button>
      </form>
    </AuthCard>
  );
}
