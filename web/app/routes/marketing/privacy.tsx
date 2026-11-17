import type { ReactNode } from "react";
import type { Route } from "./+types/privacy";
import { Link } from "react-router";
import { BRAND } from "@shared/brand";
import { LIMITS } from "@shared/constants";
import { LegalPage, LegalValue, Todo, type LegalSection } from "~/components/marketing/LegalPage";
import { LEGAL } from "~/content/legal";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Politique de confidentialité",
    description: `Comment ${BRAND.name} collecte et protège vos données personnelles : finalités, bases légales, durées de conservation, sous-traitants et droits RGPD.`,
    path: "/confidentialite",
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Accueil", path: "/" },
        { name: "Politique de confidentialité", path: "/confidentialite" },
      ]),
    ],
  });

const dpoMail = <a href={`mailto:${LEGAL.dpoContact}`}>{LEGAL.dpoContact}</a>;

interface Treatment {
  purpose: string;
  basis: ReactNode;
  retention: ReactNode;
}

const TREATMENTS: Treatment[] = [
  {
    purpose: "Création et gestion du compte, authentification",
    basis: "Exécution du contrat (art. 6.1.b RGPD)",
    retention: (
      <>
        Durée du compte, puis suppression dans les 30 jours suivant la clôture, sous réserve des obligations légales.{" "}
        <Todo>préciser si les comptes inactifs sont supprimés (ex. après 3 ans d'inactivité, après information)</Todo>
      </>
    ),
  },
  {
    purpose: "Fourniture des formations, suivi de progression et résultats de quiz",
    basis: "Exécution du contrat",
    retention: "Durée du compte",
  },
  {
    purpose: "Paiement, facturation et comptabilité",
    basis: "Exécution du contrat et obligation légale (art. 6.1.c RGPD)",
    retention: "Pièces comptables et factures : 10 ans à compter de la clôture de l'exercice (art. L123-22 du Code de commerce)",
  },
  {
    purpose: "Forum : publication de messages, profil public, modération et signalements",
    basis: "Exécution du contrat",
    retention: "Tant que le compte existe ; les messages sont anonymisés (et non supprimés) après la suppression du compte",
  },
  {
    purpose: "Sécurité, prévention de la fraude et du partage de compte, protection des contenus (filigrane, limitation des appareils)",
    basis: "Intérêt légitime de l'éditeur à protéger son service et ses contenus (art. 6.1.f RGPD)",
    retention: "Journaux techniques et de sécurité : 12 mois maximum",
  },
  {
    purpose: "Emails transactionnels (confirmation de commande, vérification d'adresse, réinitialisation du mot de passe, informations sur l'abonnement)",
    basis: "Exécution du contrat",
    retention: "Durée du compte",
  },
  {
    purpose: "Support client et réclamations",
    basis: "Exécution du contrat et intérêt légitime",
    retention: "Durée du traitement de la demande, puis 3 ans à des fins probatoires",
  },
  {
    purpose: "Prospection par email (nouveautés, offres)",
    basis: (
      <>
        Consentement (art. 6.1.a RGPD) ; pour les clients, intérêt légitime pour des produits ou services analogues (art. L34-5
        du Code des postes et des communications électroniques), avec possibilité de s'y opposer à tout moment
      </>
    ),
    retention: "3 ans à compter du dernier contact, ou jusqu'à la désinscription",
  },
  {
    purpose: "Mesure d'audience",
    basis: "Consentement",
    retention: "Aucun outil de mesure d'audience n'est utilisé à ce jour",
  },
];

const sections: LegalSection[] = [
  {
    id: "responsable",
    title: "Responsable de traitement",
    content: (
      <>
        <p>
          Le responsable des traitements de données personnelles mis en œuvre sur le site {BRAND.domain} et la plateforme{" "}
          {BRAND.name} est <LegalValue>{LEGAL.companyName}</LegalValue>, <LegalValue>{LEGAL.legalForm}</LegalValue>, dont le
          siège social est situé <LegalValue>{LEGAL.address}</LegalValue> (ci-après « nous »).
        </p>
        <p>
          Pour toute question relative à vos données personnelles ou pour exercer vos droits, vous pouvez écrire à {dpoMail}.
        </p>
        <p>
          La présente politique est établie conformément au règlement (UE) 2016/679 du 27 avril 2016 (« RGPD ») et à la loi n°
          78-17 du 6 janvier 1978 modifiée (« Informatique et Libertés »).
        </p>
      </>
    ),
  },
  {
    id: "donnees",
    title: "Données collectées",
    content: (
      <>
        <ul>
          <li>
            <strong>Compte :</strong> adresse email, nom affiché, et mot de passe, géré par Firebase Authentication et conservé
            uniquement sous forme hachée (nous n'y avons jamais accès en clair).
          </li>
          <li>
            <strong>Profil du forum :</strong> nom affiché, photo de profil et courte biographie facultatives.
          </li>
          <li>
            <strong>Apprentissage :</strong> formations suivies, progression, réponses et résultats aux quiz.
          </li>
          <li>
            <strong>Contributions :</strong> messages, discussions et signalements publiés sur le forum.
          </li>
          <li>
            <strong>Commandes et facturation :</strong> produits achetés, montants, dates, statut de l'abonnement, identifiant
            client Stripe et, pour les professionnels, informations de facturation. Le paiement est traité par Stripe : nous
            ne voyons jamais votre numéro de carte complet.
          </li>
          <li>
            <strong>Données techniques et de sécurité :</strong> adresse IP, type de navigateur, identifiant d'appareil
            aléatoire utilisé pour la lecture des vidéos et la limitation à {LIMITS.maxConcurrentDevices} appareils simultanés,
            journal des accès aux clés de déchiffrement des vidéos, jetons de sécurité App Check.
          </li>
          <li>
            <strong>Filigrane :</strong> un filigrane nominatif, dérivé des informations de votre compte, est affiché sur les
            vidéos pendant la lecture afin de dissuader leur diffusion non autorisée.
          </li>
          <li>
            <strong>Support :</strong> contenu des échanges que vous nous adressez par email.
          </li>
        </ul>
        <p>
          Les données signalées comme obligatoires dans les formulaires sont nécessaires à la fourniture du service ; à défaut,
          nous ne pourrions pas créer votre compte ou traiter votre commande. Aucune décision produisant des effets juridiques
          à votre égard n'est prise sur le seul fondement d'un traitement automatisé : toute suspension de compte fait l'objet
          d'un examen humain.
        </p>
      </>
    ),
  },
  {
    id: "finalites",
    title: "Finalités, bases légales et durées de conservation",
    content: (
      <>
        <div className="overflow-x-auto">
          <table>
            <caption className="sr-only">Finalités des traitements, bases légales et durées de conservation</caption>
            <thead>
              <tr>
                <th scope="col">Finalité</th>
                <th scope="col">Base légale</th>
                <th scope="col">Durée de conservation</th>
              </tr>
            </thead>
            <tbody>
              {TREATMENTS.map((t) => (
                <tr key={t.purpose}>
                  <td>{t.purpose}</td>
                  <td>{t.basis}</td>
                  <td>{t.retention}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          À l'issue de ces durées, les données sont supprimées ou anonymisées. Certaines données peuvent être conservées plus
          longtemps, en archivage intermédiaire à accès restreint, lorsque cela est nécessaire au respect d'une obligation
          légale ou à la constatation, l'exercice ou la défense de droits en justice.
        </p>
      </>
    ),
  },
  {
    id: "destinataires",
    title: "Destinataires et sous-traitants",
    content: (
      <>
        <p>
          Vos données sont accessibles aux seules personnes habilitées de notre équipe, dans la limite de leurs attributions
          (support, modération, administration). Elles ne sont jamais vendues. Nous faisons appel aux prestataires suivants,
          liés par un contrat conforme à l'article 28 du RGPD :
        </p>
        <ul>
          <li>
            <strong>Google (Google Ireland Limited / Google LLC)</strong> — Firebase Authentication (comptes), Cloud Firestore
            (base de données, région eur3 — Union européenne), Cloud Functions (région europe-west1 — Belgique), Cloud Storage
            (fichiers), Firebase Hosting (hébergement du site), App Check et reCAPTCHA Enterprise (protection contre les
            robots et les abus).
          </li>
          <li>
            <strong>Stripe Payments Europe, Limited</strong> (Irlande) — traitement des paiements et gestion des abonnements.
            Pour la prévention de la fraude et le respect de ses obligations réglementaires, Stripe agit en qualité de
            responsable de traitement autonome (voir{" "}
            <a href="https://stripe.com/fr/privacy" target="_blank" rel="noopener noreferrer">
              sa politique de confidentialité
            </a>
            ).
          </li>
          <li>
            <strong>Klarna Bank AB (publ)</strong> (Suède) — paiement en plusieurs fois, lorsque vous choisissez ce moyen de
            paiement ; Klarna traite alors vos données en qualité de responsable de traitement pour l'évaluation de votre
            éligibilité (voir{" "}
            <a href="https://www.klarna.com/fr/confidentialite/" target="_blank" rel="noopener noreferrer">
              sa politique de confidentialité
            </a>
            ).
          </li>
          <li>
            <strong>Cloudflare, Inc.</strong> (États-Unis) — stockage (R2) et diffusion des vidéos de formation via son
            réseau de distribution de contenus.
          </li>
          <li>
            <strong>Envoi des emails transactionnels :</strong> <Todo>nom, pays et rôle du prestataire d'emails</Todo>
          </li>
        </ul>
        <p>
          Vos données peuvent également être communiquées aux autorités administratives ou judiciaires lorsque la loi l'exige.
        </p>
      </>
    ),
  },
  {
    id: "transferts",
    title: "Transferts hors de l'Union européenne",
    content: (
      <>
        <p>
          Nos données de production sont hébergées dans l'Union européenne. Certains prestataires ou leurs sous-traitants
          ultérieurs, notamment Google LLC, Stripe, Inc. et Cloudflare, Inc., peuvent toutefois accéder à des données depuis
          les États-Unis ou y traiter des données (par exemple pour la sécurité, le support ou la diffusion des contenus).
        </p>
        <p>
          Ces sociétés sont certifiées au titre du cadre de protection des données UE–États-Unis (EU-US Data Privacy
          Framework), reconnu comme offrant un niveau de protection adéquat par la décision d'adéquation de la Commission
          européenne du 10 juillet 2023. À défaut, ou en complément, les transferts sont encadrés par les clauses
          contractuelles types adoptées par la Commission européenne (article 46 du RGPD). Vous pouvez obtenir une copie de
          ces garanties en nous écrivant à {dpoMail}.
        </p>
      </>
    ),
  },
  {
    id: "securite",
    title: "Sécurité",
    content: (
      <>
        <p>Nous mettons en œuvre des mesures techniques et organisationnelles adaptées aux risques, notamment :</p>
        <ul>
          <li>chiffrement de toutes les communications (TLS) et en-têtes de sécurité, dont HSTS ;</li>
          <li>stockage des mots de passe sous forme hachée par Firebase Authentication ;</li>
          <li>
            vérification de l'origine des requêtes (App Check) et protection contre les robots, avec limitation du débit des
            actions sensibles ;
          </li>
          <li>
            règles d'accès strictes à la base de données, application du principe du moindre privilège et authentification
            multifacteur pour les comptes d'administration ;
          </li>
          <li>chiffrement des vidéos et délivrance de jetons de lecture à durée de vie courte.</li>
        </ul>
        <p>
          En cas de violation de données susceptible d'engendrer un risque pour vos droits et libertés, nous notifions la CNIL
          dans les conditions prévues à l'article 33 du RGPD et, lorsque la loi l'exige, nous vous en informons.
        </p>
      </>
    ),
  },
  {
    id: "droits",
    title: "Vos droits",
    content: (
      <>
        <p>
          Conformément aux articles 15 à 22 du RGPD et à la loi Informatique et Libertés, vous disposez des droits suivants sur
          vos données :
        </p>
        <ul>
          <li>droit d'accès et droit de rectification ;</li>
          <li>droit à l'effacement et droit à la limitation du traitement ;</li>
          <li>droit à la portabilité des données que vous nous avez fournies ;</li>
          <li>
            droit d'opposition, notamment à tout moment et sans motif à la prospection, et aux traitements fondés sur notre
            intérêt légitime pour des raisons tenant à votre situation particulière ;
          </li>
          <li>droit de retirer votre consentement à tout moment, sans remettre en cause la licéité des traitements antérieurs ;</li>
          <li>
            droit de définir des directives relatives au sort de vos données après votre décès (article 85 de la loi
            Informatique et Libertés).
          </li>
        </ul>
        <h3>En libre-service</h3>
        <p>
          Depuis votre espace <Link to="/app/compte">Mon compte</Link>, vous pouvez à tout moment modifier vos informations,
          exporter vos données dans un format structuré et lisible par machine, et supprimer votre compte. Chaque email de
          prospection contient un lien de désinscription.
        </p>
        <h3>Par email</h3>
        <p>
          Vous pouvez également exercer vos droits en écrivant à {dpoMail}. Nous pourrons vous demander de justifier de votre
          identité en cas de doute raisonnable. Nous répondons dans un délai d'un mois à compter de la réception de la demande,
          prolongeable de deux mois compte tenu de la complexité ou du nombre de demandes, auquel cas vous en serez informé.
        </p>
        <h3>Réclamation</h3>
        <p>
          Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous pouvez introduire une
          réclamation auprès de la Commission nationale de l'informatique et des libertés (CNIL), 3 place de Fontenoy, TSA
          80715, 75334 Paris Cedex 07 —{" "}
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">
            www.cnil.fr
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: "mineurs",
    title: "Mineurs",
    content: (
      <p>
        Le service est destiné aux personnes âgées de 15 ans et plus. Conformément à l'article 45 de la loi Informatique et
        Libertés, lorsqu'un traitement repose sur le consentement, un mineur de moins de 15 ans ne peut y consentir seul : le
        consentement doit être donné conjointement par le mineur et le ou les titulaires de l'autorité parentale. Les achats
        effectués par un mineur requièrent l'autorisation de ses représentants légaux. Si vous constatez qu'un mineur de moins
        de 15 ans nous a communiqué des données sans cette autorisation, contactez-nous à {dpoMail} afin que nous les
        supprimions.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies et traceurs",
    content: (
      <p>
        Nous n'utilisons par défaut que des traceurs strictement nécessaires au fonctionnement et à la sécurité du service,
        exemptés de consentement. Le détail de ces traceurs et la gestion de vos préférences figurent dans notre{" "}
        <Link to="/cookies">politique cookies</Link>.
      </p>
    ),
  },
  {
    id: "modifications",
    title: "Modifications",
    content: (
      <p>
        Nous pouvons faire évoluer la présente politique, notamment pour tenir compte d'évolutions légales ou de nouveaux
        traitements. La date de dernière mise à jour figure en tête de page. En cas de modification substantielle, vous en serez
        informé par email ou par un message sur le site avant son entrée en vigueur.
      </p>
    ),
  },
];

export default function Privacy() {
  return (
    <LegalPage
      title="Politique de confidentialité"
      path="/confidentialite"
      lead={`Quelles données ${BRAND.name} collecte, pourquoi, combien de temps elles sont conservées et comment exercer vos droits.`}
      sections={sections}
    />
  );
}
