import { CheckCircle2, Mail } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { AuthCard } from "~/components/auth/AuthCard";
import { Alert, Button } from "~/components/ui";
import { errorMessage } from "~/lib/api";
import { FullPageSpinner, resendVerification, signOut, useAuth, verificationCooldownLeft } from "~/lib/auth";
import { auth } from "~/lib/firebase";
import { privateMeta } from "~/lib/seo";

export const meta = () => privateMeta("Vérifiez votre email");

const COOLDOWN = 60;

export default function VerifyEmail() {
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState<"resend" | "check" | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);

  useEffect(() => setCooldown(verificationCooldownLeft(COOLDOWN)), []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const check = useCallback(
    async (silent: boolean) => {
      if (!silent) {
        setBusy("check");
        setNotice(null);
      }
      try {
        await refresh();
        if (auth().currentUser?.emailVerified) {
          navigate("/app", { replace: true });
        } else if (!silent) {
          setNotice({ tone: "info", text: "Votre adresse n'est pas encore vérifiée. Cliquez sur le lien reçu par email, puis réessayez." });
        }
      } catch (err) {
        if (!silent) setNotice({ tone: "error", text: errorMessage(err) });
      } finally {
        if (!silent) setBusy(null);
      }
    },
    [refresh, navigate],
  );

  // Vérification silencieuse au retour sur l'onglet (l'utilisateur a cliqué le lien dans un autre onglet).
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void check(true);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  async function resend() {
    setBusy("resend");
    setNotice(null);
    try {
      await resendVerification();
      setCooldown(COOLDOWN);
      setNotice({ tone: "success", text: "Un nouvel email de vérification vient d'être envoyé." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function logout() {
    await signOut();
    navigate("/connexion", { replace: true });
  }

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/connexion" replace />;

  if (user.emailVerified) {
    return (
      <AuthCard title="Adresse vérifiée">
        <div className="flex flex-col items-center text-center">
          <CheckCircle2 className="size-12 text-brand-600" aria-hidden />
          <p className="mt-4 text-ink-700">Votre adresse email est confirmée. Bienvenue !</p>
          <Button className="mt-6" onClick={() => navigate("/app", { replace: true })}>
            Accéder à mon espace
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Vérifiez votre adresse email">
      <div className="flex flex-col items-center text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-700">
          <Mail className="size-7" aria-hidden />
        </span>
        <p className="mt-4 text-ink-700">
          Nous avons envoyé un lien de confirmation à <strong className="break-all text-ink-900">{user.email}</strong>.
        </p>
        <p className="mt-2 text-sm text-ink-500">
          Cliquez sur ce lien pour activer votre compte. Pensez à vérifier vos courriers indésirables.
        </p>
      </div>

      <div className="mt-6 space-y-3" aria-live="polite">
        {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        <Button className="w-full" onClick={() => check(false)} loading={busy === "check"} disabled={busy !== null}>
          J'ai vérifié mon email
        </Button>
        <Button variant="secondary" className="w-full" onClick={resend} loading={busy === "resend"} disabled={busy !== null || cooldown > 0}>
          {cooldown > 0 ? `Renvoyer l'email (${cooldown} s)` : "Renvoyer l'email"}
        </Button>
      </div>

      <p className="mt-6 text-center text-sm text-ink-600">
        Ce n'est pas votre adresse ?{" "}
        <button type="button" onClick={logout} className="font-semibold text-brand-700 hover:underline">
          Se déconnecter
        </button>
      </p>
    </AuthCard>
  );
}
