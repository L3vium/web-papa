/**
 * Garde d'accès du forum : affiche le contenu si la lecture est autorisée (config/site.forumAccess),
 * sinon une carte d'invitation élégante (connexion, adhésion, vérification d'email).
 * Les requêtes Firestore des pages forum ne doivent être lancées QUE sous cette garde.
 */
import { CircleCheck, Lock, LogIn, MailCheck, MessagesSquare, ShieldCheck, Sparkles, UserPlus, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { FullPageSpinner } from "~/lib/auth";
import { ButtonLink, cx } from "~/components/ui";
import { ForumAccessProvider, useComputeForumAccess, useForumAccess, type ForumDenial } from "./access";

export function ForumGate({ children }: { children: ReactNode }) {
  const state = useComputeForumAccess();
  if (state.loading) return <FullPageSpinner />;
  if (!state.canRead) {
    return (
      <main className="container-page py-12 sm:py-20">
        <AccessCard denial={state.readDenial ?? "logged_out"} mode="read" />
      </main>
    );
  }
  return <ForumAccessProvider value={state}>{children}</ForumAccessProvider>;
}

const BENEFITS = [
  { icon: MessagesSquare, text: "Posez vos questions techniques et obtenez des réponses de professionnels." },
  { icon: Users, text: "Préparez vos entretiens avec d'autres candidats en banque, audit et gestion d'actifs." },
  { icon: Sparkles, text: "Partagez retours d'expérience, ressources et opportunités de stage ou d'alternance." },
];

function useNextParam() {
  const { pathname, search, hash } = useLocation();
  return encodeURIComponent(pathname + search + hash);
}

/** Carte pleine page affichée quand la lecture est refusée. */
function AccessCard({ denial, mode }: { denial: ForumDenial; mode: "read" | "write" }) {
  const next = useNextParam();
  const copy = cardCopy(denial, mode);
  return (
    <section
      aria-labelledby="forum-gate-title"
      className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl bg-ink-950 text-white shadow-2xl shadow-ink-950/20"
    >
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-24 size-80 rounded-full bg-brand-500/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-20 size-96 rounded-full bg-gold-400/10 blur-3xl" />
      <div className="relative grid gap-10 p-8 sm:p-12 md:grid-cols-[1.2fr_1fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-gold-300 uppercase">
            <Lock className="size-3.5" aria-hidden /> La communauté
          </span>
          <h1 id="forum-gate-title" className="mt-4 font-display text-3xl font-semibold sm:text-4xl">
            {copy.title}
          </h1>
          <p className="mt-4 text-ink-200">{copy.text}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {denial === "logged_out" && (
              <>
                <ButtonLink to={`/connexion?suite=${next}`} variant="gold" size="lg">
                  <LogIn className="size-4" aria-hidden /> Connectez-vous
                </ButtonLink>
                <ButtonLink to={`/inscription?suite=${next}`} size="lg" className="bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15">
                  <UserPlus className="size-4" aria-hidden /> Créer un compte
                </ButtonLink>
              </>
            )}
            {denial === "not_member" && (
              <ButtonLink to="/tarifs" variant="gold" size="lg">
                <Sparkles className="size-4" aria-hidden /> Devenir membre
              </ButtonLink>
            )}
            {denial === "unverified" && (
              <ButtonLink to="/verifier-email" variant="gold" size="lg">
                <MailCheck className="size-4" aria-hidden /> Vérifier mon email
              </ButtonLink>
            )}
            {denial === "banned" && (
              <ButtonLink to="/compte-suspendu" variant="gold" size="lg">
                En savoir plus
              </ButtonLink>
            )}
          </div>
        </div>
        <ul className="space-y-4 self-center rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
          {BENEFITS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3 text-sm text-ink-100">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 text-brand-300">
                <Icon className="size-4" aria-hidden />
              </span>
              <span>{text}</span>
            </li>
          ))}
          <li className="flex items-center gap-2 border-t border-white/10 pt-4 text-xs text-ink-300">
            <ShieldCheck className="size-4 text-gold-400" aria-hidden /> Espace modéré, bienveillant et sans publicité.
          </li>
        </ul>
      </div>
    </section>
  );
}

function cardCopy(denial: ForumDenial, mode: "read" | "write") {
  switch (denial) {
    case "logged_out":
      return {
        title: mode === "read" ? "Rejoignez la discussion" : "Connectez-vous pour participer",
        text: "Le forum rassemble étudiants, jeunes diplômés et professionnels de la finance. Connectez-vous ou créez votre compte gratuitement pour y accéder.",
      };
    case "not_member":
      return {
        title: "Le forum est réservé aux membres",
        text: "En devenant membre, vous accédez aux formations et à une communauté active : entraide sur les cas techniques, partage de retours d'entretiens et échanges directs avec les formateurs.",
      };
    case "unverified":
      return {
        title: "Vérifiez votre adresse email",
        text: "Pour protéger la communauté contre le spam, l'accès au forum nécessite une adresse email vérifiée. Cela ne prend qu'un instant.",
      };
    case "banned":
      return {
        title: "Votre compte est suspendu",
        text: "Vous ne pouvez plus accéder au forum pour le moment. Contactez le support si vous pensez qu'il s'agit d'une erreur.",
      };
  }
}

/**
 * Encart compact remplaçant un éditeur quand l'utilisateur peut lire mais pas écrire.
 * Renvoie null si l'écriture est autorisée.
 */
export function WriteCta({ className, action = "participer" }: { className?: string; action?: string }) {
  const { canWrite, writeDenial } = useForumAccess();
  const next = useNextParam();
  if (canWrite || !writeDenial) return null;
  const content: Record<ForumDenial, { text: string; cta: ReactNode }> = {
    logged_out: {
      text: `Connectez-vous pour ${action}.`,
      cta: (
        <div className="flex flex-wrap gap-2">
          <ButtonLink to={`/connexion?suite=${next}`} size="sm">Se connecter</ButtonLink>
          <ButtonLink to={`/inscription?suite=${next}`} size="sm" variant="secondary">Créer un compte</ButtonLink>
        </div>
      ),
    },
    not_member: {
      text: `Devenez membre pour ${action} et échanger avec la communauté.`,
      cta: <ButtonLink to="/tarifs" size="sm" variant="gold">Voir les offres</ButtonLink>,
    },
    unverified: {
      text: `Vérifiez votre adresse email pour ${action}.`,
      cta: <ButtonLink to="/verifier-email" size="sm">Vérifier mon email</ButtonLink>,
    },
    banned: {
      text: "Votre compte est suspendu : vous ne pouvez pas participer.",
      cta: <Link to="/compte-suspendu" className="text-sm font-semibold text-brand-700 underline">En savoir plus</Link>,
    },
  };
  const c = content[writeDenial];
  return (
    <div className={cx("flex flex-col gap-3 rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100 sm:flex-row sm:items-center sm:justify-between", className)}>
      <p className="flex items-center gap-2 text-sm text-ink-700">
        <CircleCheck className="size-4 shrink-0 text-brand-600" aria-hidden /> {c.text}
      </p>
      {c.cta}
    </div>
  );
}
