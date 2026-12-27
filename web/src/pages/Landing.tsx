import { Building2, Download, Factory, House, Sprout, Truck, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Dawra, type Pose } from '../art';

const APK = import.meta.env.VITE_APK_URL ?? 'https://github.com/aouchteti2-boop/composte-plus/releases/download/essai/composte-plus.apk';

const Wave = ({ d }: { d: number }) => <svg className="lp-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden><path d={['M0 50C240 0 480 90 760 44S1220 10 1440 56V91H0Z', 'M0 30C300 90 560 0 860 40S1260 84 1440 26V91H0Z', 'M0 56C200 20 520 84 800 34S1200 26 1440 60V91H0Z'][d % 3]} /></svg>;

const STEPS: { pose: Pose; title: string; text: string; who: string; tone: string }[] = [
  { pose: 'dodo', tone: 'l1', title: 'Vous déclarez', text: "Choisissez une catégorie, estimez le poids et demandez la collecte. Dawra dort encore : une estimation n'est pas une quantité confirmée.", who: 'Citoyens, restaurants, cafés, marchés, écoles' },
  { pose: 'eveil', tone: 'l2', title: "L'agent collecte et pèse", text: 'Un agent passe à la date prévue et pèse vos déchets sur place. Dawra se réveille et se remplit d’épluchures.', who: 'Agents de collecte' },
  { pose: 'germe', tone: 'l3', title: 'Le centre composte', text: 'Vos déchets rejoignent un lot suivi à la main, étape par étape. Ils deviennent de la terre, et Dawra germe.', who: 'Centres de compostage' },
  { pose: 'sourire', tone: 'l4', title: 'Le compost retourne à la terre', text: 'Le compost est pesé, puis remis aux agriculteurs. Dawra fleurit : le cycle est complet et peut recommencer.', who: 'Agriculteurs et jardins' },
];
const ROLES: [LucideIcon, string, string][] = [
  [House, 'Foyers et citoyens', 'Déclarez vos épluchures et suivez votre contribution.'], [UtensilsCrossed, 'Restaurants, cafés, marchés', 'Faites collecter vos déchets végétaux aux dates qui vous conviennent.'], [Building2, 'Écoles et institutions', 'Valorisez les déchets du jardin et sensibilisez au tri.'],
  [Truck, 'Agents de collecte', 'Retrouvez vos collectes et confirmez les quantités sur place.'], [Factory, 'Centres de compostage', 'Suivez vos lots, votre rendement et votre stock.'], [Sprout, 'Agriculteurs', 'Consultez le compost disponible près de chez vous.'],
];

export function Landing() {
  useEffect(() => { document.title = 'COMPOSTE PLUS | Vos déchets d’aujourd’hui, la terre de demain'; }, []);
  return <div className="lp">
    <header className="lp-nav"><a className="lp-brand" href="#haut"><img src="/logo.png" alt="" width={42} height={42} />COMPOSTE PLUS</a><nav aria-label="Navigation principale"><a href="#cycle">Le cycle</a><a href="#pour-qui">Pour qui ?</a><a href="#application">L'application</a></nav><Link className="btn plain" to="/connexion">Espace pro</Link></header>
    <main>
      <section className="lp-hero" id="haut"><div className="lp-sun" aria-hidden /><div className="lp-hero-text"><h1>Vos déchets d'aujourd'hui, la terre de demain.</h1><p>COMPOSTE PLUS relie ceux qui trient, ceux qui collectent et ceux qui cultivent. Suivez vos épluchures jusqu'au compost.</p><div className="lp-cta"><a className="btn primary" href="#application">Obtenir l'application</a><a className="btn plain" href="#cycle">Voir le cycle</a></div></div>
        <Dawra pose="salut" size={560} className="lp-dawra" />
        <svg className="lp-hills" viewBox="0 0 1440 300" preserveAspectRatio="none" aria-hidden><path d="M0 120C260 20 520 90 800 70S1240 10 1440 70V300H0Z" fill="#9fc56a" /><path d="M0 180C300 110 600 190 900 150S1280 120 1440 160V300H0Z" fill="#3f9a5f" /></svg></section>
      <div id="cycle" />
      {STEPS.map((s, i) => <section key={s.title} className={`lp-layer ${s.tone}`}><Wave d={i} /><div className="lp-row"><Dawra pose={s.pose} size={340} /><div><h2>{s.title}</h2><p>{s.text}</p><small>{s.who}</small></div></div></section>)}
      <section className="lp-light" id="pour-qui"><Wave d={2} /><div className="lp-in"><h2>Chacun a sa place dans le cycle</h2><ul className="lp-roles">{ROLES.map(([I, t, d]) => <li key={t}><span><I size={24} aria-hidden /></span><div><h3>{t}</h3><p>{d}</p></div></li>)}</ul></div></section>
      <section className="lp-app" id="application"><div className="lp-in"><div><h2>Dawra vous accompagne dans l'application</h2><p>Elle vous guide pour vos premiers pas, compte vos jours de suite et fête vos badges. Elle n'évolue qu'avec des kilos pesés et confirmés, jamais avec des estimations.</p><div className="lp-cta"><a className="btn lime" href={APK}><Download size={18} aria-hidden />Télécharger pour Android</a></div><small>Version d'essai. Android 9 ou plus récent.</small></div>
        <figure><img src="/landing/application.webp" width={540} height={1200} loading="lazy" alt="Accueil de l'application : contribution, raccourcis et message de Dawra" /><figcaption>Données de démonstration</figcaption></figure></div></section>
    </main>
    <footer className="lp-foot"><div className="lp-in"><a className="lp-brand" href="#haut"><img src="/logo.png" alt="" width={38} height={38} />COMPOSTE PLUS</a><p>Projet de fin d'études, Licence en Développement des Systèmes d'Information.</p><Link to="/connexion">Espace professionnel</Link></div></footer>
  </div>;
}
