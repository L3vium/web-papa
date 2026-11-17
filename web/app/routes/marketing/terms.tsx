import type { Route } from "./+types/terms";
import { Link } from "react-router";
import { BRAND } from "@shared/brand";
import { LIMITS } from "@shared/constants";
import { LegalPage, LegalValue, Todo, type LegalSection } from "~/components/marketing/LegalPage";
import { LEGAL, isTodo } from "~/content/legal";
import { breadcrumbJsonLd, seo } from "~/lib/seo";

export const meta: Route.MetaFunction = () =>
  seo({
    title: "Conditions générales de vente",
    description: `CGV ${BRAND.name} : formations en ligne à l'unité et abonnement Accès total, prix, paiement, accès, résiliation, rétractation et garanties.`,
    path: "/cgv",
    jsonLd: [
      breadcrumbJsonLd([
        { name: "Accueil", path: "/" },
        { name: "CGV", path: "/cgv" },
      ]),
    ],
  });

const mail = <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>;

const mediatorUrl: string = LEGAL.mediator.url;
const mediatorLink = isTodo(mediatorUrl) ? (
  <LegalValue>{mediatorUrl}</LegalValue>
) : (
  <a href={mediatorUrl} target="_blank" rel="noopener noreferrer">
    {mediatorUrl.replace(/^https?:\/\//, "")}
  </a>
);

const sections: LegalSection[] = [
  {
    id: "objet",
    title: "Objet et champ d'application",
    content: (
      <>
        <p>
          Les présentes conditions générales de vente (ci-après les « CGV ») régissent les ventes de formations en ligne et
          d'abonnements conclues à distance sur le site <a href={BRAND.url}>{BRAND.domain}</a> (ci-après « le Site ») entre{" "}
          <LegalValue>{LEGAL.companyName}</LegalValue> (ci-après « l'Éditeur ») et toute personne physique ou morale
          procédant à un achat (ci-après « le Client »). Est « consommateur » au sens de l'article liminaire du Code de la
          consommation toute personne physique agissant à des fins qui n'entrent pas dans le cadre de son activité
          commerciale, industrielle, artisanale, libérale ou agricole.
        </p>
        <p>
          Toute commande implique l'acceptation sans réserve des CGV en vigueur au jour de la commande, que le Client
          reconnaît avoir lues avant de valider son achat. Elles sont accessibles à tout moment sur le Site et peuvent être
          téléchargées ou imprimées. L'Éditeur peut les modifier à tout moment ; les CGV applicables sont celles en vigueur à
          la date de la commande, sous réserve des stipulations particulières prévues pour l'abonnement (article «
          Abonnement et résiliation »).
        </p>
        <p>
          L'utilisation de l'espace membre et du forum est en outre soumise aux règles de conduite figurant dans les présentes.
          Le Client déclare être majeur et juridiquement capable de contracter ou, s'il est mineur, disposer de l'autorisation
          de ses représentants légaux.
        </p>
      </>
    ),
  },
  {
    id: "vendeur",
    title: "Identification du vendeur",
    content: (
      <>
        <ul>
          <li>
            <LegalValue>{LEGAL.companyName}</LegalValue>, <LegalValue>{LEGAL.legalForm}</LegalValue> au capital de{" "}
            <LegalValue>{LEGAL.shareCapital}</LegalValue>
          </li>
          <li>
            Siège social : <LegalValue>{LEGAL.address}</LegalValue>
          </li>
          <li>
            SIREN <LegalValue>{LEGAL.siren}</LegalValue> — RCS <LegalValue>{LEGAL.rcs}</LegalValue>
          </li>
          <li>
            N° de TVA intracommunautaire : <LegalValue>{LEGAL.vatNumber}</LegalValue>
          </li>
          <li>
            Téléphone : <LegalValue>{LEGAL.phone}</LegalValue> — Email : {mail}
          </li>
        </ul>
        <p>
          Voir également les <Link to="/mentions-legales">mentions légales</Link>.
        </p>
      </>
    ),
  },
  {
    id: "produits",
    title: "Produits proposés",
    content: (
      <>
        <p>
          L'Éditeur propose des formations en ligne consacrées aux risques bancaires, à la conformité et à la finance durable, sous forme de contenus numériques
          non fournis sur un support matériel. Les caractéristiques essentielles de chaque formation (programme, nombre et
          durée des vidéos, prérequis, ressources incluses) sont présentées sur sa page de présentation, que le Client est
          invité à consulter avant toute commande.
        </p>
        <h3>Formations à l'unité</h3>
        <p>
          L'achat d'une formation à l'unité donne accès, pour le seul compte du Client, aux vidéos de la formation, aux quiz
          d'évaluation, aux ressources téléchargeables éventuellement associées (fiches, supports) ainsi qu'au suivi de
          progression. L'accès à l'espace de discussion (forum) associé à la formation dépend des réglages définis par
          l'Éditeur pour chaque formation (accès réservé aux acheteurs, aux membres inscrits ou lecture publique), tels
          qu'indiqués sur sa page de présentation.
        </p>
        <h3>Abonnement « Accès total »</h3>
        <p>
          L'abonnement « Accès total », proposé avec une périodicité mensuelle ou annuelle, donne accès, pendant toute sa durée,
          à l'ensemble des formations du catalogue, au forum, ainsi qu'aux nouvelles formations publiées pendant la période
          d'abonnement. L'accès aux contenus prend fin à l'expiration de l'abonnement, sauf pour les formations que le Client
          aurait par ailleurs achetées à l'unité.
        </p>
        <p>
          Le catalogue est susceptible d'évoluer : l'Éditeur peut ajouter, mettre à jour ou retirer des formations, sans
          préjudice des droits acquis par les Clients ayant acheté une formation à l'unité (article « Accès aux contenus »).
          La liste des offres et leurs prix figurent sur la page <Link to="/tarifs">Tarifs</Link>.
        </p>
      </>
    ),
  },
  {
    id: "prix",
    title: "Prix",
    content: (
      <>
        <p>
          Les prix sont indiqués en euros, toutes taxes comprises (TTC), incluant la TVA au taux en vigueur. Pour les
          consommateurs résidant dans un autre État membre de l'Union européenne, la TVA applicable est, le cas échéant, celle
          de leur pays de résidence, conformément aux règles applicables aux services fournis par voie électronique. Aucuns
          frais de livraison ne sont facturés.
        </p>
        <p>
          Le prix applicable est celui affiché sur le Site et rappelé dans le récapitulatif au moment de la validation de la
          commande. Pour l'abonnement, le prix s'entend par période (mois ou année) et est prélevé au début de chaque
          période.
        </p>
        <p>
          L'Éditeur peut proposer des offres promotionnelles ou des codes de réduction, valables dans les conditions et pour
          la durée indiquées. Toute annonce de réduction de prix respecte l'article L112-1-1 du Code de la consommation : le
          prix antérieur de référence est le prix le plus bas pratiqué au cours des trente jours précédant la réduction.
        </p>
      </>
    ),
  },
  {
    id: "commande",
    title: "Commande",
    content: (
      <>
        <p>
          Toute commande nécessite la création préalable d'un compte personnel sur le Site, avec une adresse email valide. Le
          processus de commande comprend les étapes suivantes :
        </p>
        <ol>
          <li>sélection de la formation ou de la formule d'abonnement (mensuelle ou annuelle) ;</li>
          <li>connexion au compte ou création de celui-ci ;</li>
          <li>
            acceptation des présentes CGV, demande d'accès immédiat au contenu et renonciation expresse au droit de
            rétractation (voir l'article « Droit de rétractation ») ;
          </li>
          <li>
            redirection vers la page de paiement sécurisée, qui présente un récapitulatif de la commande (produit, prix TTC,
            périodicité le cas échéant) permettant au Client de vérifier le détail de sa commande et d'en corriger les
            éventuelles erreurs avant de la confirmer ;
          </li>
          <li>validation de la commande par un bouton portant une mention claire de l'obligation de paiement, puis paiement.</li>
        </ol>
        <p>
          Le contrat est conclu à la confirmation du paiement. L'Éditeur adresse alors au Client, par email, une confirmation
          de la commande reprenant les informations essentielles du contrat, son accord exprès à l'exécution immédiate et sa
          renonciation au droit de rétractation (article L221-13 du Code de la consommation), ainsi que la facture
          correspondante. Ces documents constituent un support durable que le Client est invité à conserver.
        </p>
        <p>
          L'Éditeur se réserve le droit de refuser ou d'annuler toute commande d'un Client avec lequel existerait un litige
          relatif au paiement d'une commande antérieure ou en cas de suspicion légitime de fraude.
        </p>
      </>
    ),
  },
  {
    id: "paiement",
    title: "Paiement",
    content: (
      <>
        <p>
          Le paiement est exigible immédiatement à la commande. Il est traité par le prestataire de paiement sécurisé Stripe
          (Stripe Payments Europe, Limited), selon les moyens proposés sur la page de paiement :
        </p>
        <ul>
          <li>carte bancaire (CB, Visa, Mastercard, et autres réseaux acceptés) ;</li>
          <li>Apple Pay ou Google Pay, selon l'appareil et le navigateur utilisés ;</li>
          <li>
            pour les achats de formations à l'unité, paiement en plusieurs fois via Klarna, sous réserve d'éligibilité et
            d'acceptation par Klarna. Ce moyen de paiement est soumis aux conditions générales de Klarna, qui sont présentées
            au Client avant validation ; l'Éditeur reçoit le paiement intégral et n'intervient pas dans la relation entre le
            Client et Klarna.
          </li>
        </ul>
        <p>
          Les paiements font l'objet d'une authentification forte lorsque la réglementation l'exige (3D Secure). L'Éditeur
          n'a jamais accès aux données bancaires complètes du Client et ne les stocke pas : elles sont transmises de manière
          chiffrée directement à Stripe, certifié PCI-DSS.
        </p>
        <p>
          Pour l'abonnement, le Client autorise le prélèvement automatique du prix de chaque nouvelle période sur le moyen de
          paiement enregistré, qu'il peut modifier à tout moment depuis son espace membre. En cas d'échec de paiement, l'accès
          aux contenus de l'abonnement peut être suspendu jusqu'à régularisation, après information du Client.
        </p>
      </>
    ),
  },
  {
    id: "acces",
    title: "Accès aux contenus",
    content: (
      <>
        <h3>Mise à disposition</h3>
        <p>
          L'accès aux contenus achetés est ouvert immédiatement après la confirmation du paiement, depuis l'espace membre du
          Client. En cas de difficulté d'accès, le Client est invité à contacter le service client à l'adresse {mail}.
        </p>
        <h3>Durée d'accès des formations à l'unité</h3>
        <p>
          Une formation achetée à l'unité reste accessible pendant toute la durée d'exploitation de la formation par
          l'Éditeur. <Todo>confirmer la durée d'accès des achats à l'unité : « à vie » (durée d'exploitation) ou durée fixe, ex. 24 mois à compter de l'achat</Todo>{" "}
          En cas d'arrêt de l'exploitation d'une formation, l'Éditeur en informe les Clients concernés par email au moins
          trois mois à l'avance.
        </p>
        <h3>Prérequis techniques</h3>
        <p>
          L'accès aux formations nécessite une connexion internet haut débit et un navigateur récent (dernières versions de
          Chrome, Firefox, Safari ou Edge) sur ordinateur, tablette ou smartphone. Les vidéos sont diffusées en streaming et
          ne sont pas téléchargeables. Pour lutter contre le partage de compte, la lecture simultanée des vidéos est limitée à{" "}
          {LIMITS.maxConcurrentDevices} appareils par compte.
        </p>
        <h3>Disponibilité</h3>
        <p>
          L'Éditeur s'efforce d'assurer l'accessibilité du Site 24 h/24 et 7 j/7, sans y être tenu par une obligation de
          résultat. L'accès peut être temporairement interrompu pour des opérations de maintenance, de mise à jour ou en cas de
          force majeure ou de défaillance d'un prestataire technique ; l'Éditeur s'efforce alors d'en informer les Clients et
          de rétablir le service dans les meilleurs délais. Les contenus peuvent être mis à jour pour en préserver
          l'actualité et la conformité.
        </p>
      </>
    ),
  },
  {
    id: "abonnement",
    title: "Abonnement et résiliation",
    content: (
      <>
        <h3>Durée et renouvellement</h3>
        <p>
          L'abonnement « Accès total » est souscrit pour une durée d'un mois ou d'un an, selon la formule choisie, à compter
          de la date de souscription. Il est reconduit tacitement pour des périodes successives de même durée, sauf
          résiliation par le Client.
        </p>
        <p>
          Pour l'abonnement annuel, conformément à l'article L215-1 du Code de la consommation, l'Éditeur informe le Client par
          email, au plus tôt trois mois et au plus tard un mois avant le terme de la période en cours, de la possibilité de
          ne pas reconduire son abonnement. À défaut de cette information, le Client peut résilier sans frais à tout moment à
          compter de la date de reconduction ; les sommes versées après la date de reconduction lui sont alors remboursées dans
          un délai de trente jours à compter de la résiliation, déduction faite des sommes correspondant à l'exécution du
          contrat jusqu'à celle-ci.
        </p>
        <h3>Résiliation par le Client</h3>
        <p>
          Le Client peut résilier son abonnement à tout moment, sans frais ni justification, directement en ligne depuis son
          espace membre (<Link to="/app/compte">Mon compte</Link>) au moyen du portail de gestion de l'abonnement opéré par
          Stripe. Cette fonctionnalité de résiliation par voie électronique, facilement accessible, est conforme à l'article
          L215-1-1 du Code de la consommation ; le Client reçoit une confirmation de la résiliation par email. Il peut
          également demander la résiliation par email à {mail}.
        </p>
        <p>
          La résiliation prend effet à la fin de la période d'abonnement en cours, jusqu'à laquelle le Client conserve l'accès
          aux contenus. La période entamée reste due et ne donne lieu à aucun remboursement au prorata, sous réserve de
          l'exercice du droit de rétractation dans les conditions de l'article suivant et des dispositions légales impératives.
        </p>
        <h3>Évolution du prix</h3>
        <p>
          L'Éditeur peut faire évoluer le prix de l'abonnement. Toute modification est notifiée au Client par email au moins
          trente jours avant son entrée en vigueur ; elle ne s'applique qu'à compter de la période suivant cette notification.
          Le Client qui refuse le nouveau prix peut résilier son abonnement avant son application, sans frais.
        </p>
        <h3>Résiliation par l'Éditeur</h3>
        <p>
          En cas de manquement grave du Client aux présentes CGV (notamment aux articles « Propriété intellectuelle et usage
          personnel » et « Forum »), l'Éditeur peut résilier l'abonnement dans les conditions prévues à ces articles.
        </p>
      </>
    ),
  },
  {
    id: "retractation",
    title: "Droit de rétractation",
    content: (
      <>
        <h3>Principe</h3>
        <p>
          Conformément à l'article L221-18 du Code de la consommation, le consommateur dispose en principe d'un délai de
          quatorze jours à compter de la conclusion du contrat pour exercer son droit de rétractation, sans avoir à motiver sa
          décision ni à supporter d'autres coûts que ceux prévus par la loi.
        </p>
        <h3>Formations à l'unité : renonciation en cas d'accès immédiat</h3>
        <p>
          Les formations constituent des contenus numériques non fournis sur un support matériel. En application de l'article
          L221-28, 13° du Code de la consommation, le droit de rétractation ne peut pas être exercé lorsque l'exécution a
          commencé après accord préalable exprès du consommateur et renoncement exprès à son droit de rétractation.
        </p>
        <p>
          Lors de la commande, le Client coche une case par laquelle il demande expressément l'accès immédiat à la formation,
          avant l'expiration du délai de rétractation, et reconnaît qu'il perd ainsi son droit de rétractation dès le début de
          la fourniture du contenu. La confirmation de cet accord et de cette renonciation lui est adressée sur support durable
          (email de confirmation de commande), conformément à l'article L221-13 du Code de la consommation. L'accès étant
          ouvert dès la confirmation du paiement, le droit de rétractation ne peut plus être exercé à compter de cet instant.
        </p>
        <h3>Abonnement « Accès total »</h3>
        <p>
          L'abonnement donne accès à des contenus numériques fournis en continu ; la même demande d'accès immédiat et la même
          renonciation expresse sont recueillies lors de la souscription, avec confirmation sur support durable, de sorte que
          l'exception de l'article L221-28, 13° précitée s'applique.
        </p>
        <p>
          Dans l'hypothèse où l'abonnement serait qualifié de contrat de prestation de services, le Client ayant demandé
          l'exécution immédiate du service conserve son droit de rétractation pendant quatorze jours ; s'il l'exerce, il reste
          redevable, conformément à l'article L221-25 du Code de la consommation, d'un montant proportionnel au service fourni
          jusqu'à la communication de sa décision de se rétracter, et le droit de rétractation ne peut plus être exercé pour
          un service pleinement exécuté avant la fin du délai (article L221-28, 1°).
        </p>
        <h3>Modalités d'exercice, lorsque le droit est applicable</h3>
        <p>
          Le consommateur notifie sa décision, avant l'expiration du délai, au moyen d'une déclaration dénuée d'ambiguïté
          adressée par email à {mail} ou par courrier à <LegalValue>{LEGAL.companyName}</LegalValue>,{" "}
          <LegalValue>{LEGAL.address}</LegalValue>, ou au moyen du modèle ci-dessous. L'Éditeur rembourse les sommes dues au
          plus tard dans les quatorze jours suivant la réception de cette décision, en utilisant le même moyen de paiement que
          celui utilisé pour la transaction initiale (article L221-24).
        </p>
        <p>
          <em>Modèle de formulaire de rétractation</em> — À l'attention de <LegalValue>{LEGAL.companyName}</LegalValue>,{" "}
          <LegalValue>{LEGAL.address}</LegalValue>, {LEGAL.email} : « Je vous notifie par la présente ma rétractation du
          contrat portant sur la fourniture du contenu numérique / la prestation de services ci-dessous : [désignation]. Commandé le : [date]. Nom du consommateur :
          […]. Adresse du consommateur : […]. Date : […]. Signature (uniquement en cas de notification sur papier). »
        </p>
        <h3>Garantie commerciale « satisfait ou remboursé »</h3>
        <p>
          <Todo>décider si une garantie « satisfait ou remboursé » commerciale est proposée (ex. 14 jours si moins de 20 % de la formation consultée) — sinon supprimer ce paragraphe</Todo>{" "}
          Indépendamment du droit de rétractation, l'Éditeur peut, à titre commercial, rembourser une formation achetée à
          l'unité sur demande adressée à {mail} dans les quatorze jours suivant l'achat, à condition que moins de 20 % des
          contenus de la formation aient été consultés. Le remboursement entraîne la fermeture de l'accès à la formation. Cette
          garantie commerciale ne s'applique pas aux abonnements et s'ajoute, sans s'y substituer, aux garanties légales.
        </p>
      </>
    ),
  },
  {
    id: "garanties-legales",
    title: "Garanties légales de conformité",
    content: (
      <>
        <p>
          Le consommateur bénéficie de la garantie légale de conformité applicable aux contenus et services numériques, prévue
          aux articles L224-25-1 et suivants du Code de la consommation. L'Éditeur est tenu de fournir un contenu conforme au
          contrat ainsi que les mises à jour nécessaires au maintien de sa conformité.
        </p>
        <ul>
          <li>
            Pour une fourniture continue (abonnement, ou accès dans la durée à une formation à l'unité), l'Éditeur répond des
            défauts de conformité qui apparaissent pendant toute la durée de fourniture ; pour une fourniture ponctuelle, de ceux
            qui apparaissent dans les deux ans suivant la fourniture.
          </li>
          <li>
            Le consommateur n'a pas à prouver l'existence du défaut de conformité au moment de la fourniture, dans les
            conditions prévues par la loi.
          </li>
          <li>
            Il a droit à la mise en conformité du contenu ou, à défaut, dans les cas prévus par la loi, à une réduction du prix
            ou à la résolution du contrat, sans frais.
          </li>
        </ul>
        <p>Toute réclamation au titre de la garantie peut être adressée au service client à {mail}.</p>
      </>
    ),
  },
  {
    id: "propriete-intellectuelle",
    title: "Propriété intellectuelle et usage personnel",
    content: (
      <>
        <p>
          Les formations et l'ensemble de leurs contenus (vidéos, textes, quiz, supports, ressources) sont protégés par le droit
          d'auteur et demeurent la propriété exclusive de l'Éditeur ou de ses ayants droit. L'achat ou l'abonnement confère au
          Client une licence d'utilisation personnelle, non exclusive, non cessible et non transférable, limitée à un usage
          privé de formation et à la durée de son droit d'accès.
        </p>
        <h3>Interdictions</h3>
        <p>Sont notamment strictement interdits, sauf autorisation écrite et préalable de l'Éditeur :</p>
        <ul>
          <li>
            la reproduction, le téléchargement, l'aspiration, la capture ou l'enregistrement d'écran ou audio de tout ou partie
            des contenus ;
          </li>
          <li>
            la diffusion, la publication, la revente, la location, le prêt ou la mise à disposition des contenus à des tiers,
            gratuitement ou contre rémunération, y compris dans un cadre professionnel ou collectif ;
          </li>
          <li>
            le partage des identifiants de connexion ou du compte, ainsi que toute utilisation simultanée d'un même compte par
            plusieurs personnes ;
          </li>
          <li>le contournement ou la tentative de contournement des mesures techniques de protection.</li>
        </ul>
        <h3>Mesures techniques de protection</h3>
        <p>
          Pour protéger ses contenus, l'Éditeur met en œuvre des mesures techniques, dont le Client est informé et qu'il
          accepte : chiffrement et diffusion sécurisée des vidéos, affichage d'un filigrane nominatif propre au compte du
          Client pendant la lecture, limitation du nombre d'appareils pouvant lire simultanément les vidéos
          ({LIMITS.maxConcurrentDevices} appareils), et détection des usages anormaux. Les données traitées à ce titre sont
          décrites dans la <Link to="/confidentialite">politique de confidentialité</Link>.
        </p>
        <h3>Sanctions</h3>
        <p>
          Tout manquement au présent article autorise l'Éditeur, après mise en demeure restée sans effet pendant huit jours
          (ou sans délai en cas d'urgence, notamment de diffusion massive des contenus), à suspendre ou résilier le compte du
          Client sans remboursement, sans préjudice de tous dommages et intérêts et des poursuites pour contrefaçon (articles
          L335-2 et suivants du Code de la propriété intellectuelle).
        </p>
      </>
    ),
  },
  {
    id: "forum",
    title: "Forum et contributions",
    content: (
      <>
        <p>
          Le forum est un espace d'échange entre membres. Son accès dépend des réglages définis par l'Éditeur (lecture publique,
          membres inscrits ou acheteurs). En y participant, le Client s'engage à respecter les règles de conduite suivantes :
        </p>
        <ul>
          <li>adopter un ton courtois et respectueux ; aucun propos injurieux, diffamatoire, discriminatoire ou harcelant ;</li>
          <li>ne publier aucun contenu illicite, ni aucune donnée personnelle d'un tiers sans son accord ;</li>
          <li>
            ne pas diffuser de publicité, de sollicitation commerciale, de spam, ni de recommandation ou sollicitation
            d'investissement ;
          </li>
          <li>ne pas reproduire les contenus des formations ni porter atteinte aux droits de tiers ;</li>
          <li>respecter les limites techniques de publication (fréquence des messages, liens pour les comptes récents).</li>
        </ul>
        <p>
          Le Client est seul responsable des contenus qu'il publie. L'Éditeur, en sa qualité d'hébergeur de ces contributions,
          n'exerce pas de contrôle a priori ; il dispose d'un outil de signalement et retire promptement tout contenu
          manifestement illicite qui lui est signalé. Il peut masquer ou supprimer un message, verrouiller une discussion et,
          en cas de manquements répétés ou graves, suspendre l'accès au forum ou résilier le compte. Les décisions de
          modération significatives sont motivées et peuvent être contestées auprès de {mail}.
        </p>
        <p>
          Le Client concède à l'Éditeur, à titre gratuit et non exclusif, le droit d'héberger, de reproduire et d'afficher ses
          contributions sur le forum pour les besoins du service, pour la durée de protection des droits. En cas de suppression
          du compte, les messages publiés peuvent être conservés sous une forme anonymisée afin de préserver la cohérence des
          discussions.
        </p>
      </>
    ),
  },
  {
    id: "responsabilite",
    title: "Responsabilité",
    content: (
      <>
        <p>
          L'Éditeur est tenu d'une obligation de moyens quant à la fourniture des formations et au fonctionnement du Site. Sa
          responsabilité ne saurait être engagée en cas de mauvaise utilisation du service par le Client, d'incompatibilité de
          son équipement, de faute d'un tiers ou de force majeure.
        </p>
        <p>
          Les formations ont une visée exclusivement pédagogique et d'orientation professionnelle. Elles ne constituent en
          aucun cas un conseil en investissement, un conseil financier, fiscal ou juridique personnalisé, ni une
          recommandation d'acheter ou de vendre un instrument financier. L'Éditeur ne garantit ni l'obtention d'un emploi, d'un
          stage, d'une admission ou d'un examen, ni l'atteinte d'un résultat particulier, ceux-ci dépendant notamment de
          l'implication du Client et de facteurs extérieurs.
        </p>
        <p>
          Les stipulations du présent article s'appliquent sans préjudice des droits dont le consommateur bénéficie en vertu des
          dispositions légales impératives, notamment au titre des garanties légales.
        </p>
      </>
    ),
  },
  {
    id: "donnees-personnelles",
    title: "Données personnelles",
    content: (
      <p>
        Les données personnelles du Client sont traitées par l'Éditeur pour la gestion de son compte, de ses commandes et de
        l'accès aux formations, conformément au RGPD et à la loi « Informatique et Libertés ». Les modalités de ces traitements
        et les droits du Client sont décrits dans la <Link to="/confidentialite">politique de confidentialité</Link> et la{" "}
        <Link to="/cookies">politique cookies</Link>.
      </p>
    ),
  },
  {
    id: "service-client",
    title: "Service client et réclamations",
    content: (
      <p>
        Pour toute question, demande d'information ou réclamation, le service client est joignable par email à {mail}, ou par
        courrier à <LegalValue>{LEGAL.companyName}</LegalValue>, <LegalValue>{LEGAL.address}</LegalValue>. L'Éditeur s'efforce
        de répondre dans les meilleurs délais.
      </p>
    ),
  },
  {
    id: "mediation",
    title: "Médiation de la consommation",
    content: (
      <>
        <p>
          Conformément aux articles L612-1 et suivants du Code de la consommation, le consommateur peut recourir gratuitement
          au service de médiation dont relève l'Éditeur :
        </p>
        <ul>
          <li>
            <LegalValue>{LEGAL.mediator.name}</LegalValue>
          </li>
          <li>
            Adresse : <LegalValue>{LEGAL.mediator.address}</LegalValue>
          </li>
          <li>Site internet : {mediatorLink}</li>
        </ul>
        <p>
          Le consommateur ne peut saisir le médiateur qu'après avoir tenté, au préalable, de résoudre son litige directement
          auprès du service client par une réclamation écrite, et au plus tard un an après cette réclamation. Le recours à la
          médiation est facultatif.
        </p>
      </>
    ),
  },
  {
    id: "droit-applicable",
    title: "Droit applicable et juridiction compétente",
    content: (
      <p>
        Les présentes CGV sont soumises au droit français, sans préjudice des dispositions impératives plus protectrices de la
        loi du pays de résidence habituelle du consommateur. En cas de litige, et à défaut de solution amiable, le consommateur
        peut saisir, à son choix, outre l'une des juridictions territorialement compétentes en vertu du Code de procédure
        civile, la juridiction du lieu où il demeurait au moment de la conclusion du contrat ou de la survenance du fait
        dommageable (article R631-3 du Code de la consommation). Pour les Clients professionnels, compétence exclusive est
        attribuée aux tribunaux du ressort du siège social de l'Éditeur.
      </p>
    ),
  },
  {
    id: "professionnels",
    title: "Clients professionnels",
    content: (
      <>
        <p>
          Les présentes CGV s'appliquent également aux Clients agissant à des fins professionnelles, à l'exception des
          stipulations réservées aux consommateurs (notamment le droit de rétractation, la garantie légale de conformité des
          contenus numériques et la médiation de la consommation).
        </p>
        <ul>
          <li>
            Une facture faisant apparaître la TVA est émise pour chaque paiement. Le Client professionnel peut renseigner, lors
            du paiement ou sur demande à {mail}, la raison sociale, l'adresse et le numéro de TVA intracommunautaire devant
            figurer sur une facture nominative.
          </li>
          <li>
            Chaque achat ou abonnement est strictement individuel : l'accès d'un collaborateur supplémentaire nécessite un
            compte et un achat distincts.
          </li>
          <li>
            À ce jour, les formations ne sont pas éligibles au Compte personnel de formation (CPF).
          </li>
        </ul>
      </>
    ),
  },
];

export default function Terms() {
  return (
    <LegalPage
      title="Conditions générales de vente"
      path="/cgv"
      lead={`Les conditions applicables à l'achat des formations ${BRAND.name} à l'unité et à l'abonnement « Accès total ».`}
      sections={sections}
    />
  );
}
