import { useEffect, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { LangSwitch } from '../lang';
import { APK, SITE } from '../site';

export const Brand = ({ to = '/' }: { to?: string }) => <Link className="lp-brand" to={to}><img src="/logo.png" alt="" width={42} height={42} />COMPOSTE PLUS</Link>;
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}<ExternalLink size={14} aria-label="(nouvel onglet)" /></a>;
const LAW = { dechets: 'https://faolex.fao.org/docs/pdf/tun157217.pdf', donnees: 'https://www.ins.tn/sites/default/files/2020-04/Loi%2063-2004%20Fr.pdf', inpdp: 'https://www.inpdp.nat.tn' };

export function Footer() {
  return <footer className="foot"><div className="lp-in">
    <div className="foot-main"><div className="foot-brand"><Brand /><p>La plateforme qui suit les déchets organiques, de la cuisine jusqu'à la terre.</p>
      <ul>{SITE.email && <li><Mail size={17} aria-hidden /><a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>}{SITE.telephone && <li><Phone size={17} aria-hidden /><a href={`tel:${SITE.telephone.replace(/\s/g, '')}`}>{SITE.telephone}</a></li>}<li><MapPin size={17} aria-hidden />{SITE.adresse || 'Tunisie'}</li></ul></div>
      <nav aria-label="Plateforme"><h2>Plateforme</h2><a href="/#cycle">Le cycle du compost</a><a href="/#tri">Apprendre à trier</a><a href="/#pour-qui">Pour qui ?</a><a href="/#simulateur">Simulateur</a><a href="/#questions">Questions fréquentes</a></nav>
      <nav aria-label="Accès"><h2>Accès</h2><Link to="/connexion">Espace professionnel</Link><a href={APK}>Application Android</a></nav>
      <nav aria-label="Informations légales"><h2>Informations légales</h2><Link to="/conditions">Conditions d'utilisation</Link><Link to="/confidentialite">Confidentialité</Link><Link to="/cookies">Cookies</Link><Link to="/mentions-legales">Mentions légales</Link></nav>
      <nav aria-label="Lois applicables"><h2>Lois applicables</h2><Out href={LAW.dechets}>Loi n° 96-41 sur les déchets</Out><Out href={LAW.donnees}>Loi n° 2004-63 sur les données personnelles</Out><Out href={LAW.inpdp}>INPDP</Out></nav></div>
    <div className="foot-end"><span>© {new Date().getFullYear()} {SITE.editeur || 'COMPOSTE PLUS'}. Tous droits réservés.</span><span>Aucun cookie publicitaire, aucun suivi.</span></div>
  </div></footer>;
}

type Section = [string, ReactNode];
/** Construites à l'affichage, une fois le dictionnaire chargé. */
const makePages = (): Record<string, { title: string; intro: string; sections: Section[] }> => { const contact = SITE.email ? <>Écrivez à <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</> : <>Adressez votre demande à l'administrateur de la plateforme.</>;
return {
  conditions: { title: "Conditions d'utilisation", intro: "Ces conditions s'appliquent au site et à l'application Android COMPOSTE PLUS. En créant un compte, vous les acceptez.", sections: [
    ['Le service', <p>COMPOSTE PLUS permet de déclarer des déchets organiques, de demander leur collecte, de suivre leur compostage et d'enregistrer la distribution du compost. Le service met en relation les producteurs de déchets, les agents de collecte, les centres de compostage et les bénéficiaires.</p>],
    ['Votre compte', <><p>Vous donnez des informations exactes et vous les tenez à jour. Votre compte est personnel : gardez votre mot de passe secret.</p><p>Les comptes des agents, des gestionnaires et des administrateurs sont créés par l'administration de la plateforme.</p></>],
    ['Déchets acceptés', <><p>Vous pouvez déclarer des fruits et légumes, du marc de café et du thé, des coquilles d'œufs, des feuilles mortes, des tontes séchées et des résidus végétaux non traités.</p><p>Vous ne devez pas remettre de viande, de poisson, de produits laitiers, d'huiles, de plastique, de verre, de métal, de plantes malades ou traitées, ni d'excréments d'animaux. L'agent peut refuser un apport non conforme.</p></>],
    ['Quantités et collectes', <><p>La quantité que vous déclarez est une estimation. Seule la quantité pesée et confirmée par l'agent compte dans les statistiques et dans votre contribution.</p><p>Une demande de collecte n'est pas une garantie de passage à la date souhaitée. L'administration peut l'accepter, la planifier à une autre date ou la refuser en indiquant un motif.</p></>],
    ['Compost', <p>Le compost est remis selon le stock disponible dans chaque centre. Les observations de qualité sont saisies par le gestionnaire du centre et ne remplacent pas une analyse en laboratoire.</p>],
    ['Comportements interdits', <p>Il est interdit d'enregistrer de fausses informations, d'accéder au compte d'une autre personne, de perturber le service ou de contourner ses protections. Un compte qui ne respecte pas ces règles peut être désactivé.</p>],
    ['Disponibilité et responsabilité', <p>Nous faisons notre possible pour que le service reste accessible, sans pouvoir garantir une absence totale d'interruption. Chaque utilisateur reste responsable du tri de ses déchets et des informations qu'il saisit.</p>],
    ['Propriété intellectuelle', <p>Le nom COMPOSTE PLUS, le logo, la mascotte Kompi, les textes et l'interface sont protégés. Leur réutilisation demande un accord écrit.</p>],
    ['Droit applicable', <p>Ces conditions sont soumises au droit tunisien, notamment à la <Out href={LAW.dechets}>loi n° 96-41 du 10 juin 1996</Out> relative aux déchets et au contrôle de leur gestion et de leur élimination. En cas de désaccord, une solution amiable est recherchée avant toute action devant les tribunaux tunisiens compétents.</p>]] },
  confidentialite: { title: 'Politique de confidentialité', intro: "Cette page explique quelles données COMPOSTE PLUS enregistre, pourquoi, et comment exercer vos droits.", sections: [
    ...(SITE.demo ? [['Version de démonstration', <p>Le site est actuellement en version de démonstration. N'y enregistrez pas de données personnelles réelles.</p>] as Section] : []),
    ['Données enregistrées', <ul><li>Compte : nom, adresse e-mail, téléphone, adresse, type d'utilisateur et, si vous l'indiquez, votre établissement.</li><li>Activité : déclarations, photos ajoutées, demandes de collecte, quantités, lots et distributions.</li><li>Lieu : la position de la collecte, seulement si vous choisissez de la donner, et le quartier que vous indiquez.</li><li>Technique : sessions de connexion et journal des actions importantes. Si vous activez les notifications, une adresse technique fournie par votre navigateur.</li></ul>],
    ['Utilisation', <p>Ces données servent à organiser les collectes, à suivre le compostage, à calculer votre contribution, à vous envoyer des notifications dans l'application et à protéger le service. Elles ne servent pas à la publicité et ne sont pas vendues.</p>],
    ['Qui y a accès', <p>Vous voyez vos propres données. L'agent désigné voit l'adresse et les informations utiles à la collecte. Le gestionnaire du centre voit les apports qu'il reçoit. L'administrateur gère l'ensemble. La page d'accueil publique n'affiche que des totaux, sans aucun nom. Dans le classement, un quartier n'apparaît qu'à partir de deux participants ; une école y figure sous son nom.</p>],
    ['Hébergement', <p>Le site est hébergé par Render et la base de données par Neon, dans des centres de données situés à Francfort, en Allemagne. Vos données sont donc conservées hors de Tunisie.</p>],
    ['Conservation', <p>Une session de connexion expire après 30 jours. Un code de récupération est valable 15 minutes. Les données du compte et des opérations sont conservées tant que le compte existe ; les quantités confirmées restent dans l'historique de la plateforme.</p>],
    ['Sécurité', <p>Les échanges sont chiffrés (HTTPS). Les mots de passe ne sont jamais enregistrés en clair. Chaque rôle n'accède qu'aux informations dont il a besoin.</p>],
    ['Vos droits', <><p>La <Out href={LAW.donnees}>loi organique n° 2004-63 du 27 juillet 2004</Out> protège vos données à caractère personnel. Vous pouvez demander à consulter vos données, à les corriger, à vous opposer à leur traitement ou à les faire supprimer. Vous modifiez vous-même vos coordonnées depuis votre profil.</p><p>{contact} L'autorité tunisienne compétente est l'<Out href={LAW.inpdp}>Instance nationale de protection des données à caractère personnel (INPDP)</Out>.</p></>]] },
  cookies: { title: 'Cookies', intro: 'COMPOSTE PLUS utilise un seul cookie, nécessaire à la connexion.', sections: [
    ['Le cookie de session', <p>Il est créé quand vous vous connectez à l'espace professionnel. Il vous garde connecté pendant 30 jours au maximum et il est supprimé quand vous vous déconnectez. Le code de la page ne peut pas le lire et il n'est envoyé qu'à notre site.</p>],
    ['Ce que nous n’utilisons pas', <p>Nous n'utilisons ni cookie publicitaire, ni outil de mesure d'audience, ni bouton de réseau social. C'est pourquoi aucun bandeau de consentement ne s'affiche.</p>],
    ['Ce qui est gardé sur votre appareil', <p>Le site garde sur votre appareil la langue choisie, les fichiers de l'application et, pour les équipes, les dernières collectes consultées, afin de travailler sans réseau. Ces collectes sont effacées à la déconnexion. Une pesée qui n'a pas encore pu être envoyée reste sur l'appareil jusqu'à son envoi.</p>],
    ['Refuser le cookie', <p>Vous pouvez bloquer les cookies dans votre navigateur. La page d'accueil reste accessible, mais la connexion ne fonctionne plus.</p>]] },
  'mentions-legales': { title: 'Mentions légales', intro: 'Informations sur le site et ses prestataires.', sections: [
    ['Le site', <><p>COMPOSTE PLUS, plateforme de gestion des déchets organiques et de suivi du compostage.</p>{(SITE.editeur || SITE.adresse || SITE.email) && <ul>{SITE.editeur && <li>Éditeur : {SITE.editeur}{SITE.statut && `, ${SITE.statut}`}</li>}{SITE.adresse && <li>Adresse : {SITE.adresse}</li>}{SITE.email && <li>E-mail : <a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>}{SITE.telephone && <li>Téléphone : {SITE.telephone}</li>}</ul>}</>],
    ['Hébergement', <ul><li>Site et API : Render Services, Inc., <Out href="https://render.com">render.com</Out></li><li>Base de données : Neon, <Out href="https://neon.com">neon.com</Out></li><li>Fonds de carte : <Out href="https://www.openstreetmap.org/copyright">OpenStreetMap et ses contributeurs</Out></li><li>Fichier de l'application Android : GitHub, <Out href="https://github.com">github.com</Out></li></ul>],
    ['Propriété', <p>Le nom, le logo, la mascotte Kompi et l'interface appartiennent à COMPOSTE PLUS. Les polices Bricolage Grotesque et Instrument Sans et les icônes Lucide sont utilisées sous licence libre.</p>],
    ['Textes de référence', <ul><li><Out href={LAW.dechets}>Loi n° 96-41 du 10 juin 1996</Out>, relative aux déchets et au contrôle de leur gestion et de leur élimination, modifiée notamment par la loi n° 2001-14 du 30 janvier 2001.</li><li><Out href={LAW.donnees}>Loi organique n° 2004-63 du 27 juillet 2004</Out>, portant sur la protection des données à caractère personnel.</li></ul>]] },
}; };
let pages: ReturnType<typeof makePages> | null = null;
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');

export function Legal({ page }: { page: string }) {
  const all = (pages ??= makePages()); const p = all[page]; useEffect(() => { document.title = `${p.title} | COMPOSTE PLUS`; window.scrollTo(0, 0); }, [p]);
  return <div className="lp legal"><header className="lp-nav solid"><div className="lp-in"><Brand /><LangSwitch /><Link className="btn plain" to="/">Accueil</Link></div></header>
    <main className="lp-in"><aside><nav aria-label="Pages légales">{Object.entries(all).map(([k, v]) => <NavLink key={k} to={`/${k}`}>{v.title}</NavLink>)}</nav></aside>
      <article><h1>{p.title}</h1><p className="intro">{p.intro}</p><small>Dernière mise à jour : {SITE.maj}</small>{p.sections.map(([t, c], i) => <section key={t} id={slug(t)}><h2>{i + 1}. {t}</h2>{c}</section>)}</article></main><Footer /></div>;
}
export const LEGAL_PAGES = ['conditions', 'confidentialite', 'cookies', 'mentions-legales'];
