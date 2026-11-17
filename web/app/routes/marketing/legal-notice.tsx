import type { Route } from "./+types/legal-notice";
import { Link } from "react-router";
import { BRAND } from "@shared/brand";
import { LegalPage, LegalValue, type LegalSection } from "~/components/marketing/LegalPage";
import { LEGAL } from "~/content/legal";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Mentions légales",
    description: `Mentions légales du site ${BRAND.domain} : éditeur, directeur de la publication, hébergeur, propriété intellectuelle et contact.`,
    path: "/mentions-legales",
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Accueil", path: "/" },
        { name: "Mentions légales", path: "/mentions-legales" },
      ]),
    ],
  });

const sections: LegalSection[] = [
  {
    id: "editeur",
    title: "Éditeur du site",
    content: (
      <>
        <p>
          Le site <a href={BRAND.url}>{BRAND.domain}</a> (ci-après « le Site ») et la plateforme de formation {BRAND.name} sont
          édités par :
        </p>
        <ul>
          <li>
            <strong>Raison sociale :</strong> <LegalValue>{LEGAL.companyName}</LegalValue>
          </li>
          <li>
            <strong>Forme juridique :</strong> <LegalValue>{LEGAL.legalForm}</LegalValue>
          </li>
          <li>
            <strong>Capital social :</strong> <LegalValue>{LEGAL.shareCapital}</LegalValue>
          </li>
          <li>
            <strong>Siège social :</strong> <LegalValue>{LEGAL.address}</LegalValue>
          </li>
          <li>
            <strong>SIREN :</strong> <LegalValue>{LEGAL.siren}</LegalValue> — <strong>RCS :</strong>{" "}
            <LegalValue>{LEGAL.rcs}</LegalValue>
          </li>
          <li>
            <strong>N° de TVA intracommunautaire :</strong> <LegalValue>{LEGAL.vatNumber}</LegalValue>
          </li>
          <li>
            <strong>Téléphone :</strong> <LegalValue>{LEGAL.phone}</LegalValue>
          </li>
          <li>
            <strong>Email :</strong> <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>
          </li>
        </ul>
        <p>
          Ces informations sont fournies en application de l'article 6, III de la loi n° 2004-575 du 21 juin 2004 pour la
          confiance dans l'économie numérique (LCEN) et de l'article 19 de la même loi.
        </p>
      </>
    ),
  },
  {
    id: "directeur-publication",
    title: "Directeur de la publication",
    content: (
      <p>
        Le directeur de la publication est <LegalValue>{LEGAL.publicationDirector}</LegalValue>, en sa qualité de représentant
        légal de <LegalValue>{LEGAL.companyName}</LegalValue>. Il peut être contacté à l'adresse{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>
    ),
  },
  {
    id: "hebergement",
    title: "Hébergement",
    content: (
      <>
        <h3>Hébergeur du site</h3>
        <p>
          Le Site est hébergé par <LegalValue>{LEGAL.host.name}</LegalValue>, <LegalValue>{LEGAL.host.address}</LegalValue> —{" "}
          <a href={LEGAL.host.website} target="_blank" rel="noopener noreferrer">
            {LEGAL.host.website.replace(/^https?:\/\//, "")}
          </a>
          .
        </p>
        <h3>Stockage des données et diffusion des contenus</h3>
        <ul>
          <li>
            Les données de la plateforme (comptes, progression, forum) sont stockées dans Google Cloud Firestore, dans la
            région multi-zones <strong>eur3 (Union européenne)</strong>, fournie par Google Ireland Limited.
          </li>
          <li>
            Les vidéos de formation sont stockées et diffusées via le service Cloudflare R2 et le réseau de diffusion de
            Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis —{" "}
            <a href="https://www.cloudflare.com" target="_blank" rel="noopener noreferrer">
              www.cloudflare.com
            </a>
            .
          </li>
        </ul>
        <p>
          Le détail des sous-traitants et des garanties encadrant les éventuels transferts de données hors de l'Union
          européenne figure dans la <Link to="/confidentialite">politique de confidentialité</Link>.
        </p>
      </>
    ),
  },
  {
    id: "propriete-intellectuelle",
    title: "Propriété intellectuelle",
    content: (
      <>
        <p>
          L'ensemble des éléments composant le Site et la plateforme {BRAND.name} — notamment les vidéos, textes, supports de
          cours, quiz, exercices, fiches, illustrations, graphismes, logos, marques, noms de domaine, base de données et code
          logiciel — est la propriété exclusive de <LegalValue>{LEGAL.companyName}</LegalValue> ou de ses partenaires et est
          protégé par le Code de la propriété intellectuelle ainsi que par les conventions internationales applicables.
        </p>
        <p>
          Toute reproduction, représentation, adaptation, traduction, extraction, diffusion ou exploitation, totale ou partielle,
          de ces éléments, par quelque procédé et sur quelque support que ce soit (y compris le téléchargement, la capture ou
          l'enregistrement d'écran et le partage sur des réseaux ou groupes privés), sans l'autorisation écrite et préalable de
          l'éditeur, est strictement interdite.
        </p>
        <p>
          Toute exploitation non autorisée constitue une contrefaçon sanctionnée par les articles L335-2 et suivants du Code de
          la propriété intellectuelle, passible de trois ans d'emprisonnement et de 300 000 € d'amende, sans préjudice des
          dommages et intérêts pouvant être réclamés. Les conditions d'utilisation des formations achetées sont précisées dans
          les <Link to="/cgv">conditions générales de vente</Link>.
        </p>
      </>
    ),
  },
  {
    id: "donnees-personnelles",
    title: "Données personnelles",
    content: (
      <p>
        Les traitements de données personnelles mis en œuvre sur le Site sont conformes au règlement (UE) 2016/679 (RGPD) et à
        la loi n° 78-17 du 6 janvier 1978 modifiée, dite « Informatique et Libertés ». Pour connaître les données collectées,
        leurs finalités, leurs durées de conservation et la manière d'exercer vos droits, consultez notre{" "}
        <Link to="/confidentialite">politique de confidentialité</Link>. Pour toute question :{" "}
        <a href={`mailto:${LEGAL.dpoContact}`}>{LEGAL.dpoContact}</a>.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies et traceurs",
    content: (
      <p>
        Le Site n'utilise, par défaut, que des traceurs strictement nécessaires à son fonctionnement et à sa sécurité. Aucun
        traceur publicitaire n'est déposé. Pour en savoir plus et gérer vos préférences, consultez notre{" "}
        <Link to="/cookies">politique cookies</Link>.
      </p>
    ),
  },
  {
    id: "liens",
    title: "Liens hypertextes",
    content: (
      <>
        <p>
          Le Site peut contenir des liens vers des sites tiers. L'éditeur n'exerce aucun contrôle sur ces sites et décline toute
          responsabilité quant à leur contenu, leur disponibilité ou leurs pratiques en matière de données personnelles.
        </p>
        <p>
          La création de liens pointant vers la page d'accueil du Site est autorisée, à condition qu'ils ne portent pas atteinte
          à l'image de {BRAND.name} et ne laissent pas croire à un partenariat inexistant. Tout lien profond vers les contenus de
          formation réservés aux membres, ainsi que toute technique de cadrage (« framing ») ou d'intégration de ces contenus,
          sont interdits.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    content: (
      <p>
        Pour toute question relative au Site, à son contenu ou pour signaler un contenu illicite, vous pouvez écrire à{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> ou par courrier à <LegalValue>{LEGAL.companyName}</LegalValue>,{" "}
        <LegalValue>{LEGAL.address}</LegalValue>.
      </p>
    ),
  },
];

export default function LegalNotice() {
  return (
    <LegalPage
      title="Mentions légales"
      path="/mentions-legales"
      lead={`Les informations légales relatives à l'éditeur et à l'hébergement du site ${BRAND.name}.`}
      sections={sections}
    />
  );
}
