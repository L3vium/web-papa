import type { Route } from "./+types/cookies";
import { Link } from "react-router";
import { BRAND } from "@shared/brand";
import { LegalPage, type LegalSection } from "~/components/marketing/LegalPage";
import { Button } from "~/components/ui";
import { LEGAL } from "~/content/legal";
import { CONSENT_STORAGE_KEY, useConsent } from "~/lib/consent";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Politique cookies",
    description: `Les cookies et traceurs utilisés par ${BRAND.name} : uniquement des traceurs nécessaires par défaut, aucune publicité. Gérez vos préférences.`,
    path: "/cookies",
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Accueil", path: "/" },
        { name: "Politique cookies", path: "/cookies" },
      ]),
    ],
  });

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Seul élément interactif de la page : affiche le choix courant et rouvre le panneau de préférences. */
function ConsentManager() {
  const { ready, consent, openPreferences } = useConsent();

  return (
    <div className="my-6 rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100">
      <p className="mt-0" aria-live="polite">
        {!ready ? (
          "Chargement de votre choix…"
        ) : consent ? (
          <>
            <strong>Votre choix actuel :</strong> mesure d'audience {consent.analytics ? "acceptée" : "refusée"}, traceurs
            marketing {consent.marketing ? "acceptés" : "refusés"} — enregistré le {formatDay(consent.decidedAt)}.
          </>
        ) : (
          <>
            <strong>Aucun choix enregistré :</strong> tous les traceurs soumis à consentement sont refusés par défaut.
          </>
        )}
      </p>
      <Button variant="secondary" onClick={openPreferences} disabled={!ready} className="mt-2">
        Gérer mes préférences cookies
      </Button>
    </div>
  );
}

interface Tracker {
  name: string;
  provider: string;
  purpose: string;
  storage: string;
  duration: string;
}

const TRACKERS: Tracker[] = [
  {
    name: "Session de connexion (Firebase Authentication)",
    provider: `${BRAND.name} / Google (Firebase)`,
    purpose: "Maintenir votre connexion à l'espace membre",
    storage: "IndexedDB (firebaseLocalStorageDb)",
    duration: "Jusqu'à la déconnexion",
  },
  {
    name: CONSENT_STORAGE_KEY,
    provider: BRAND.name,
    purpose: "Mémoriser vos choix en matière de cookies",
    storage: "localStorage",
    duration: "6 mois",
  },
  {
    name: "fc.deviceId",
    provider: BRAND.name,
    purpose: "Identifiant aléatoire d'appareil pour la lecture des vidéos et la limitation des appareils simultanés (anti-partage de compte)",
    storage: "localStorage (à défaut sessionStorage)",
    duration: "Jusqu'à l'effacement des données du navigateur",
  },
  {
    name: "fc.verificationSentAt",
    provider: BRAND.name,
    purpose: "Éviter l'envoi répété de l'email de vérification d'adresse",
    storage: "sessionStorage",
    duration: "Fermeture de l'onglet",
  },
  {
    name: "fc-announcement-dismissed",
    provider: BRAND.name,
    purpose: "Ne plus afficher une annonce que vous avez masquée",
    storage: "sessionStorage",
    duration: "Fermeture de l'onglet",
  },
  {
    name: "App Check / reCAPTCHA Enterprise",
    provider: "Google",
    purpose:
      "Sécurité : vérifier que les requêtes adressées à nos serveurs (connexion, espace membre, paiement, forum) proviennent du site et non de robots. Chargé avec le service d'authentification ; Google peut déposer ses propres cookies (ex. _GRECAPTCHA)",
    storage: "Cookies google.com, IndexedDB",
    duration: "Jusqu'à 6 mois (cookie _GRECAPTCHA) ; jetons de quelques minutes à quelques heures",
  },
  {
    name: "Cookies de paiement Stripe",
    provider: "Stripe",
    purpose: "Sécurisation du paiement et prévention de la fraude sur la page de paiement hébergée par Stripe",
    storage: "Cookies stripe.com",
    duration: "Selon la politique de Stripe (jusqu'à 1 an)",
  },
];

const sections: LegalSection[] = [
  {
    id: "definition",
    title: "Qu'est-ce qu'un cookie ou traceur ?",
    content: (
      <>
        <p>
          Un cookie, ou plus largement un traceur, est une information déposée ou lue sur votre terminal (ordinateur,
          smartphone, tablette) lors de la consultation d'un site : fichier cookie, mais aussi stockage local du navigateur
          (localStorage, sessionStorage, IndexedDB) ou identifiant technique.
        </p>
        <p>
          En application de l'article 82 de la loi Informatique et Libertés, transposant la directive « ePrivacy », le dépôt
          et la lecture de traceurs nécessitent votre consentement préalable, sauf lorsqu'ils sont strictement nécessaires à la
          fourniture du service que vous demandez ou ont pour finalité exclusive de permettre la communication par voie
          électronique.
        </p>
      </>
    ),
  },
  {
    id: "approche",
    title: "Notre approche",
    content: (
      <ul>
        <li>
          Par défaut, seuls des traceurs <strong>strictement nécessaires</strong> au fonctionnement et à la sécurité du site
          sont utilisés. Ils sont exemptés de consentement.
        </li>
        <li>
          <strong>Aucun traceur publicitaire</strong> n'est utilisé et aucune donnée n'est revendue à des tiers.
        </li>
        <li>
          <strong>Aucun outil de mesure d'audience</strong> n'est chargé à ce jour. Si nous en ajoutions un, il ne serait
          activé qu'avec votre accord, via la catégorie « Mesure d'audience » de nos préférences, et cette page serait mise à
          jour.
        </li>
      </ul>
    ),
  },
  {
    id: "liste",
    title: "Traceurs utilisés",
    content: (
      <>
        <div className="overflow-x-auto">
          <table>
            <caption className="sr-only">Liste des traceurs utilisés sur le site</caption>
            <thead>
              <tr>
                <th scope="col">Traceur</th>
                <th scope="col">Émetteur</th>
                <th scope="col">Finalité</th>
                <th scope="col">Stockage</th>
                <th scope="col">Durée</th>
                <th scope="col">Catégorie</th>
              </tr>
            </thead>
            <tbody>
              {TRACKERS.map((t) => (
                <tr key={t.name}>
                  <td>{/\s/.test(t.name) ? t.name : <code>{t.name}</code>}</td>
                  <td>{t.provider}</td>
                  <td>{t.purpose}</td>
                  <td>{t.storage}</td>
                  <td>{t.duration}</td>
                  <td>Nécessaire</td>
                </tr>
              ))}
              <tr>
                <td>Mesure d'audience</td>
                <td>—</td>
                <td>Statistiques de fréquentation</td>
                <td>—</td>
                <td>—</td>
                <td>Soumis à consentement — aucun pour le moment</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Les traceurs de sécurité (App Check / reCAPTCHA Enterprise, Stripe) sont considérés comme strictement nécessaires, au
          sens des lignes directrices de la CNIL, car ils servent exclusivement à protéger le service et les paiements contre
          les abus et la fraude. Les traceurs déposés par Google et Stripe sont soumis à leurs propres politiques de
          confidentialité. Pour en savoir plus sur le traitement des données associées, consultez notre{" "}
          <Link to="/confidentialite">politique de confidentialité</Link>.
        </p>
      </>
    ),
  },
  {
    id: "gerer",
    title: "Gérer vos préférences",
    content: (
      <>
        <p>
          Vous pouvez à tout moment consulter et modifier vos choix pour les traceurs soumis à consentement. Refuser ces
          traceurs est aussi simple que les accepter et n'a aucune incidence sur l'accès au site.
        </p>
        <ConsentManager />
        <h3>Paramètres du navigateur</h3>
        <p>
          Vous pouvez également configurer votre navigateur pour bloquer ou supprimer les cookies et données de sites. Le
          blocage des traceurs strictement nécessaires peut toutefois empêcher la connexion à votre espace membre ou la lecture
          des vidéos.
        </p>
        <ul>
          <li>
            <a href="https://support.google.com/chrome/answer/95647?hl=fr" target="_blank" rel="noopener noreferrer">
              Google Chrome
            </a>
          </li>
          <li>
            <a
              href="https://support.mozilla.org/fr/kb/cookies-informations-sites-enregistrent"
              target="_blank"
              rel="noopener noreferrer"
            >
              Mozilla Firefox
            </a>
          </li>
          <li>
            <a href="https://support.apple.com/fr-fr/guide/safari/sfri11471/mac" target="_blank" rel="noopener noreferrer">
              Safari
            </a>
          </li>
          <li>
            <a
              href="https://support.microsoft.com/fr-fr/microsoft-edge/supprimer-les-cookies-dans-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09"
              target="_blank"
              rel="noopener noreferrer"
            >
              Microsoft Edge
            </a>
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "duree",
    title: "Durée de validité du consentement",
    content: (
      <p>
        Votre choix, qu'il s'agisse d'une acceptation ou d'un refus, est conservé pendant 6 mois. À l'issue de ce délai, ou
        si vous effacez les données de votre navigateur, il vous sera de nouveau demandé.
      </p>
    ),
  },
  {
    id: "references",
    title: "Références et contact",
    content: (
      <>
        <p>
          Cette politique est établie conformément à l'article 82 de la loi n° 78-17 du 6 janvier 1978 et aux lignes
          directrices et à la recommandation de la CNIL relatives aux cookies et autres traceurs (délibérations n° 2020-091 et
          n° 2020-092 du 17 septembre 2020). Pour en savoir plus :{" "}
          <a href="https://www.cnil.fr/fr/cookies-et-autres-traceurs" target="_blank" rel="noopener noreferrer">
            cnil.fr — Cookies et autres traceurs
          </a>
          .
        </p>
        <p>
          Pour toute question : <a href={`mailto:${LEGAL.dpoContact}`}>{LEGAL.dpoContact}</a>.
        </p>
      </>
    ),
  },
];

export default function Cookies() {
  return (
    <LegalPage
      title="Politique cookies"
      path="/cookies"
      lead={`Les traceurs utilisés sur ${BRAND.name}, leur utilité et la façon de gérer vos choix.`}
      sections={sections}
    />
  );
}
