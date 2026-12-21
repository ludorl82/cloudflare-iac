/**
 * La liste des pages de tu.pitonnes.ca : SOURCE UNIQUE.
 *
 * Pour ajouter un outil : écrire sa page (une chaîne HTML), puis ajouter UNE entrée à PAGES.
 * Le routage, la carte de la vitrine et le sitemap.xml en sortent tout seuls ; la date de
 * dernière modification (lastmod) vient de pages-lastmod.js, que `node lastmod.mjs`
 * régénère (il compare l'empreinte de chaque page servie). test-site.mjs échoue si une
 * page servie manque au sitemap ou si une date est périmée.
 *
 * Ce fichier est concaténé en DERNIER (il lit IMC, PIGE_HTML, etc. définis avant lui) :
 * voir workers-telepitpit.tf.
 */
const SITE = "https://tu.pitonnes.ca";

const PAGES = [
  { path: "/imc", categorie: "divers", nom: "Calculateur d'IMC", resume: "Indice de masse corporelle, en unités métriques ou impériales.", html: IMC },
  { path: "/pige-de-noel", categorie: "divers", nom: "Pige de Noël", resume: "Tirage au sort de cadeaux, avec exclusions et résultats secrets.", html: PIGE_HTML },
  { path: "/taxes", categorie: "achats-au-quotidien", nom: "TPS et TVQ", resume: "Ajouter ou enlever les taxes d'un montant.", html: TAXES },
  { path: "/pourboire", categorie: "achats-au-quotidien", nom: "Pourboire", resume: "Avant ou après taxes, partagé entre plusieurs personnes.", html: POURBOIRE },
  { path: "/jours-ouvrables", categorie: "dates-et-heures", nom: "Jours ouvrables", resume: "Entre deux dates, sans fins de semaine ni jours fériés du Québec.", html: JOURS },
  { path: "/cuisine", categorie: "conversions", nom: "Conversions de cuisine", resume: "Tasses, cuillères, grammes, °C et °F, selon l'ingrédient.", html: CUISINE },
  { path: "/hypotheque", categorie: "maison-et-logement", nom: "Paiement hypothécaire", resume: "Selon le montant, le taux, l'amortissement et la fréquence.", html: HYPO },
  { path: "/impots", categorie: "impots-et-paie", nom: "Impôt sur le revenu", resume: "Fédéral et provincial, taux moyen et marginal, par province.", html: IMPOTS_PAGE },
  { path: "/salaire-net", categorie: "impots-et-paie", nom: "Salaire net", resume: "Du brut au net par paie : impôt, RRQ ou RPC, AE, RQAP.", html: SALAIRE },
  { path: "/electricite", categorie: "maison-et-logement", nom: "Coût d'un appareil électrique", resume: "Au tarif D d'Hydro-Québec, par jour, par mois et par année.", html: ELEC },
  { path: "/trajet", categorie: "auto", nom: "Coût d'un trajet en auto", resume: "Essence, aller-retour et partage entre passagers.", html: TRAJET },
  { path: "/peinture", categorie: "maison-et-logement", nom: "Peinture", resume: "Litres nécessaires pour les murs d'une pièce, couches comprises.", html: PEINTURE },
  { path: "/mot-de-passe", categorie: "utilitaires", nom: "Mot de passe", resume: "Générateur aléatoire, créé dans votre navigateur.", html: MDP },
  { path: "/reer", categorie: "impots-et-paie", nom: "Économie d'impôt d'un REER", resume: "Selon le revenu et la province.", html: REER },
  { path: "/prix-unitaire", categorie: "achats-au-quotidien", nom: "Prix unitaire", resume: "Comparer des formats au kilo, au litre ou à l'unité.", html: PRIX },
  { path: "/conversions", categorie: "conversions", nom: "Conversions d'unités", resume: "Pieds et pouces, cm, livres, kg, °F, milles, gallons…", html: CONV },
  { path: "/pourcentage", categorie: "achats-au-quotidien", nom: "Pourcentages et rabais", resume: "Rabais, hausse, variation entre deux prix.", html: POURC },
  { path: "/code-qr", categorie: "utilitaires", nom: "Code QR", resume: "Lien, texte ou Wi-Fi, créé dans votre navigateur.", html: QR },
  { path: "/taux-horaire", categorie: "impots-et-paie", nom: "Taux horaire et salaire annuel", resume: "Dans les deux sens, selon vos heures et vos semaines payées.", html: HORAIRE },
  { path: "/pret-auto", categorie: "auto", nom: "Prêt auto", resume: "Paiement et coût des intérêts, acompte et valeur d'échange.", html: AUTO },
  { path: "/feuille-de-temps", categorie: "impots-et-paie", nom: "Feuille de temps", resume: "Additionner ses heures par jour, pauses comprises.", html: TEMPS },
  { path: "/compteur-de-mots", categorie: "utilitaires", nom: "Compteur de mots", resume: "Mots, caractères, phrases, paragraphes et temps de lecture.", html: MOTS },
  { path: "/taxe-de-bienvenue", categorie: "maison-et-logement", nom: "Taxe de bienvenue", resume: "Droits de mutation selon le prix : tranches de Montréal ou de base, crédit pour une première habitation.", html: BIENVENUE_PAGE },
  { path: "/voiture-electrique", categorie: "auto", nom: "Voiture électrique ou essence", resume: "Coût au 100 km et par année, avec le tarif D d'Hydro-Québec.", html: VOITURE },
  { path: "/frais-de-garde", categorie: "famille-et-prestations", nom: "Frais de garde", resume: "Crédit d'impôt du Québec selon le revenu familial, comparé au tarif d'un CPE.", html: GARDE_PAGE },
  { path: "/celi", categorie: "impots-et-paie", nom: "CELI et CELIAPP", resume: "Vos droits de cotisation, selon votre naissance, votre arrivée au Canada et le passé.", html: CELI_PAGE },
  { path: "/partage-facture", categorie: "achats-au-quotidien", nom: "Partage de facture", resume: "Le minimum de virements pour que tout le monde soit quitte. Rien ne quitte l'appareil.", html: PARTAGE },
  { path: "/calcul-de-dates", categorie: "dates-et-heures", nom: "Calcul de dates", resume: "Âge exact, jours entre deux dates, date plus ou moins N jours.", html: DATES },
  { path: "/loyer", categorie: "maison-et-logement", nom: "Augmentation de loyer", resume: "Le calcul du TAL : pourcentage de base, taxes, assurances, travaux.", html: LOYER },
  { path: "/rqap", categorie: "famille-et-prestations", nom: "RQAP", resume: "Semaines et prestations d'assurance parentale, régime de base ou particulier.", html: RQAP_PAGE },
  { path: "/assurance-emploi", categorie: "famille-et-prestations", nom: "Assurance-emploi", resume: "Prestation hebdomadaire et maximum assurable.", html: AE_PAGE },
  { path: "/allocations-enfants", categorie: "famille-et-prestations", nom: "Allocations pour enfants", resume: "Allocation canadienne pour enfants et Allocation famille du Québec.", html: ENFANTS_PAGE },
  { path: "/remboursement-maison-neuve", categorie: "maison-et-logement", nom: "Remboursement TPS et TVQ, maison neuve", resume: "Habitation neuve et première habitation, selon le prix.", html: MAISON_PAGE },
  { path: "/fuseaux-horaires", categorie: "dates-et-heures", nom: "Fuseaux horaires", resume: "L'heure d'une réunion dans plusieurs villes, heure avancée comprise.", html: FUSEAUX },
  { path: "/vacances-feries", categorie: "impots-et-paie", nom: "Vacances et jours fériés", resume: "Indemnité de vacances (4 % ou 6 %), paie d'un férié et dates des jours fériés.", html: VACANCES_PAGE },
  { path: "/capacite-emprunt", categorie: "maison-et-logement", nom: "Capacité d'emprunt hypothécaire", resume: "Prix d'achat maximal : test de résistance, ratios ABD et ATD, mise de fonds.", html: EMPRUNT_PAGE },
  { path: "/carte-de-credit", categorie: "epargne-et-dettes", nom: "Rembourser une carte de crédit", resume: "Durée et intérêts, paiement minimum ou paiement fixe.", html: CARTE_PAGE },
  { path: "/chauffage", categorie: "maison-et-logement", nom: "Thermopompe ou plinthes", resume: "Coût annuel du chauffage au tarif D d'Hydro-Québec et années pour amortir.", html: CHAUFFAGE_PAGE },
  { path: "/interets-composes", categorie: "epargne-et-dettes", nom: "Intérêts composés et objectif d'épargne", resume: "Combien aurez-vous, quel versement, en combien de temps.", html: COMPOSES_PAGE },
  { path: "/temperature-ressentie", categorie: "divers", nom: "Température ressentie", resume: "Facteur éolien et humidex, avec les formules d'Environnement Canada.", html: RESSENTIE_PAGE },
  { path: "/delais-bail", categorie: "maison-et-logement", nom: "Délais d'un bail", resume: "Dates limites de l'avis de hausse, de la réponse du locataire et du recours au TAL.", html: BAIL_PAGE },
  // seule page à CSP différente (voir lien-court.js) : le champ `csp` remplace celle de HEADERS
  { path: "/lien-court", categorie: "utilitaires", nom: "Raccourcir un lien", resume: "Lien court lyn.cx, vérifié, avec aperçu de la destination et code QR.", html: LIEN_COURT, csp: LIEN_COURT_CSP },
  // Bob aide à préciser une idée d'outil, puis envoie un résumé à Ludo (bob-suggestions.js) : CSP propre aussi.
  { path: "/suggerer", categorie: "divers", nom: "Suggérer un outil à Bob", resume: "Une idée d'outil ? Bob t'aide à la préciser, puis envoie un résumé à Ludo.", html: suggererHtml(), csp: SUGG_CSP },
];

// Les catégories de la vitrine, dans l'ordre d'affichage. Chaque page de PAGES porte `categorie` =
// l'id d'une entrée d'ici ; test-categories.mjs échoue (donc la CI) si une page n'en a pas ou si
// elle en nomme une inconnue. Chaque catégorie a sa propre page (`/${id}`), au sitemap.
// Attention : « conversions » est déjà le chemin de l'outil d'unités, d'où le chemin distinct.
const CATEGORIES = [
  { id: "impots-et-paie", nom: "Impôts et paie", resume: "Impôt, salaire net, taux horaire, vacances et jours fériés, REER, CELI et feuille de temps." },
  { id: "famille-et-prestations", nom: "Famille et prestations", resume: "RQAP, assurance-emploi, allocations pour enfants et frais de garde." },
  { id: "maison-et-logement", nom: "Maison et logement", resume: "Hypothèque, capacité d'emprunt, taxe de bienvenue, loyer, délais d'un bail, chauffage, peinture et appareils électriques." },
  { id: "auto", nom: "Auto", resume: "Prêt auto, coût d'un trajet, voiture électrique ou essence." },
  { id: "achats-au-quotidien", nom: "Achats au quotidien", resume: "Taxes, pourboire, partage de facture, prix unitaire et rabais." },
  { id: "dates-et-heures", nom: "Dates et heures", resume: "Jours ouvrables, calcul de dates et fuseaux horaires." },
  { id: "conversions", nom: "Conversions", resume: "Cuisine et unités.", path: "/outils-de-conversion" },
  { id: "utilitaires", nom: "Utilitaires", resume: "Mot de passe, code QR, compteur de mots et raccourcisseur de lien." },
  { id: "epargne-et-dettes", nom: "Épargne et dettes", resume: "Intérêts composés, objectif d'épargne et remboursement d'une carte de crédit." },
  { id: "divers", nom: "Divers", resume: "IMC, température ressentie, pige de Noël et suggestions d'outils." },
];
const catPath = (c) => c.path || "/" + c.id;
const catDe = (id) => CATEGORIES.find((c) => c.id === id);
const catDePage = (page) => catDe(page.categorie);
const catParChemin = (path) => CATEGORIES.find((c) => catPath(c) === path);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const carte = (p) => `<div class="card" data-q="${esc(p.nom + " " + p.resume)}"><a href="${p.path}"><strong>${esc(p.nom)}</strong></a><br>\n<span class="mut">${esc(p.resume)}</span></div>`;

// La recherche : sans JavaScript, le champ reste caché et toutes les sections restent visibles.
// Avec : il filtre les cartes au fil de la frappe (sans accents ni majuscules), cache les sections vides.
const RECHERCHE_JS = `(function(){
var q=document.getElementById("q"),vide=document.getElementById("vide");if(!q)return;
q.hidden=false;document.getElementById("q-label").hidden=false;var pop=document.getElementById("populaires");
function n(s){return s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")}
q.addEventListener("input",function(){
 var mots=n(q.value).split(/\\s+/).filter(Boolean),total=0;if(pop)pop.hidden=mots.length>0;
 document.querySelectorAll("section[data-cat]").forEach(function(sec){
  var vus=0;sec.querySelectorAll(".card").forEach(function(c){
   var t=n(c.getAttribute("data-q")+" "+sec.getAttribute("data-cat")),ok=mots.every(function(m){return t.indexOf(m)>=0});
   c.hidden=!ok;if(ok)vus++});
  sec.hidden=vus===0;total+=vus});
 vide.hidden=total>0})})();`;

// ---- Vitrine : identité, icônes, grille (maquette) -------------------------------------------
// Tout est en ligne (SVG inline, CSS inline) : la CSP interdit toute image et toute ressource externe.
const ICONES = {
  pct: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  dollar: '<path d="M12 3v18M16 7.5c-.8-1.2-2.2-2-4-2-2.2 0-4 1.1-4 3s1.8 2.5 4 3 4 1.1 4 3-1.8 3-4 3c-1.8 0-3.2-.8-4-2"/>',
  house: '<path d="M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6"/>',
  car: '<path d="M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2h3v-2M17 16v2h3v-2"/><circle cx="8" cy="13" r=".8"/><circle cx="16" cy="13" r=".8"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  ruler: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
  key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M15 12v2"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',
  text: '<path d="M4 6h16M4 11h16M4 16h10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  gift: '<rect x="4" y="10" width="16" height="10" rx="1"/><path d="M3 7h18v3H3zM12 7v13M12 7c-1-3-5-3-4 0M12 7c1-3 5-3 4 0"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  family: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M15 20c0-2 1.2-3.8 3-4.2 1.8.4 3 2.2 3 4.2"/>',
  bolt: '<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>',
  roller: '<rect x="4" y="4" width="14" height="5" rx="1"/><path d="M18 6.5h2v5h-8v3M11 14.5h2v6h-2z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  split: '<path d="M12 4v6M12 10l-6 6M12 10l6 6"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
  bank: '<path d="M3 10 12 4l9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0zM12 12v6a2 2 0 0 0 4 0"/>',
  pot: '<path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM3 11h18M9 4c-1 1 1 2 0 3M14 4c-1 1 1 2 0 3"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0zM12 8v8"/>',
  bulle: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 10h8M8 13h5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const ICONE_DE = {
  "/imc": "heart", "/pige-de-noel": "gift", "/taxes": "pct", "/pourboire": "receipt", "/jours-ouvrables": "cal",
  "/cuisine": "pot", "/hypotheque": "house", "/impots": "bank", "/salaire-net": "dollar", "/electricite": "bolt",
  "/trajet": "car", "/peinture": "roller", "/mot-de-passe": "key", "/reer": "bank", "/prix-unitaire": "tag",
  "/conversions": "ruler", "/pourcentage": "pct", "/code-qr": "qr", "/taux-horaire": "clock", "/pret-auto": "dollar",
  "/feuille-de-temps": "clock", "/compteur-de-mots": "text", "/taxe-de-bienvenue": "key", "/voiture-electrique": "car",
  "/frais-de-garde": "family", "/celi": "bank", "/partage-facture": "split", "/calcul-de-dates": "cal", "/loyer": "house",
  "/rqap": "family", "/assurance-emploi": "umbrella", "/allocations-enfants": "family",
  "/remboursement-maison-neuve": "house", "/fuseaux-horaires": "globe", "/lien-court": "link", "/suggerer": "bulle",
  "/vacances-feries": "umbrella", "/capacite-emprunt": "bank", "/carte-de-credit": "dollar", "/chauffage": "bolt",
  "/interets-composes": "dollar", "/temperature-ressentie": "thermo", "/delais-bail": "cal",
};
const icone = (id) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
// Sprite défini une seule fois par page, puis référencé par <use> (même document : permis par la CSP).
const SPRITE = `<svg class="sprite" aria-hidden="true" focusable="false"><defs>${Object.entries(ICONES)
  .map(([id, d]) => `<symbol id="i-${id}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</symbol>`)
  .join("")}</defs></svg>`;

// Logo : un doigt qui pitonne sur une calculatrice. Original, en SVG en ligne, aux couleurs du thème.
const LOGO = `<svg class="logo" viewBox="0 0 64 64" role="img" aria-label="Logo de tu.pitonnes.ca : un doigt qui pitonne sur une calculatrice">
<rect x="8" y="6" width="38" height="52" rx="7" fill="var(--ac)"/>
<rect x="14" y="12" width="26" height="12" rx="3" fill="var(--logo-ecran)"/>
<path d="M33 18h4" stroke="var(--ac)" stroke-width="2.4" stroke-linecap="round"/>
<g fill="var(--logo-touche)"><circle cx="18" cy="32" r="3"/><circle cx="27" cy="32" r="3"/><circle cx="36" cy="32" r="3"/><circle cx="18" cy="41" r="3"/><circle cx="36" cy="41" r="3"/><circle cx="18" cy="50" r="3"/><circle cx="27" cy="50" r="3"/><circle cx="36" cy="50" r="3"/></g>
<path d="M60 62 33 44" stroke="var(--fg)" stroke-width="12" stroke-linecap="round"/>
<path d="M60 62 33 44" stroke="#f4c9a0" stroke-width="8" stroke-linecap="round"/>
<path d="M44 52.500l5.500-3" stroke="#d99e72" stroke-width="1.800" stroke-linecap="round"/>
<path d="M21 36.500c-1.500-1-1.500-3.500 0-4.500M17 38.500c-2.500-1.500-2.500-5.500 0-7" stroke="var(--fg)" stroke-width="1.800" stroke-linecap="round" fill="none" opacity=".55" transform="translate(6 -2)"/>
</svg>`;

const HOME_CSS = `
:root{--ac:#c2410c;--acfg:#fff;--ac-soft:#fff1e8;--logo-ecran:#fff;--logo-touche:#ffd9c4}
@media(prefers-color-scheme:dark){:root{--ac:#fb923c;--acfg:#1a0d04;--ac-soft:#2a1a10;--logo-ecran:#141815;--logo-touche:#1a0d04}}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.sprite{position:absolute;width:0;height:0;overflow:hidden}
main.home{max-width:72rem;padding-top:1.5rem}
.haut{display:flex;align-items:center;gap:1rem;flex-wrap:wrap}
.logo{width:4.25rem;height:4.25rem;flex:none}
.home h1{font-size:2.1rem;line-height:1.1;margin:0}
.accroche{margin:.15rem 0 0;font-size:1.25rem;font-weight:700;color:var(--ac)}
.pastille{display:inline-flex;align-items:center;gap:.4rem;margin:1rem 0 0;padding:.4rem .85rem;border-radius:999px;background:var(--ac-soft);color:var(--ac);border:1px solid var(--ac);font-size:.95rem;font-weight:600;text-decoration:none}
.pastille:hover{background:var(--ac);color:var(--acfg)}
.pastille .ic{width:1.1rem;height:1.1rem}
#q{margin-top:1.25rem;padding:.85rem 1rem;font-size:1.05rem;border-radius:12px}
.puces{display:flex;flex-wrap:wrap;gap:.5rem;margin:.9rem 0 0;padding:0;list-style:none}
.puces a{display:inline-block;padding:.45rem .9rem;border-radius:999px;border:1px solid var(--bd);background:var(--card);color:var(--fg);font-size:.95rem;font-weight:600;text-decoration:none;transition:background .15s,color .15s,border-color .15s}
.puces a:hover{background:var(--ac);border-color:var(--ac);color:var(--acfg)}
.home h2{font-size:1.3rem;margin:2.2rem 0 .8rem}
.home h2 a{color:var(--fg);text-decoration:none}.home h2 a:hover{color:var(--ac)}
.home section{scroll-margin-top:1rem}
.grille{display:grid;gap:.85rem;grid-template-columns:minmax(0,1fr)}
@media(min-width:44rem){.grille{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(min-width:68rem){.grille{grid-template-columns:repeat(3,minmax(0,1fr))}}
.home a.card{display:flex;gap:.85rem;align-items:flex-start;margin:0;padding:.95rem 1rem;color:var(--fg);text-decoration:none;transition:transform .15s,border-color .15s,box-shadow .15s}
.home a.card:hover{transform:translateY(-2px);border-color:var(--ac);box-shadow:0 6px 18px rgba(0,0,0,.12)}
.home a.card:hover .ic{background:var(--ac);color:var(--acfg)}
.home a.card strong{display:block;font-size:1.05rem;line-height:1.3}
.home a.card .mut{display:block;margin-top:.15rem;font-size:.9rem;line-height:1.4}
.ic{width:2.5rem;height:2.5rem;flex:none;padding:.5rem;border-radius:10px;background:var(--ac-soft);color:var(--ac);transition:background .15s,color .15s}
.pastille .ic,.puces .ic{padding:0;background:none;width:1.1rem;height:1.1rem}
#populaires .grille{grid-template-columns:repeat(2,minmax(0,1fr))}
@media(max-width:30rem){.home a.pop .ic{display:none}.home a.pop{padding:.8rem}}
@media(min-width:44rem){#populaires .grille{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(min-width:68rem){#populaires .grille{grid-template-columns:repeat(5,minmax(0,1fr))}}
.home a.pop{align-items:center;background:var(--ac-soft);border-color:var(--ac)}
.home a.pop strong{font-size:1rem}
.vie{margin-top:3rem;padding:1.25rem 1.25rem 1rem;border:1px solid var(--bd);border-radius:12px;background:var(--card)}
.vie h2{margin-top:0}
@media(prefers-reduced-motion:reduce){.home a.card,.ic,.puces a{transition:none}.home a.card:hover{transform:none}}
`;

const PUCES = [
  ["impots-et-paie", "Impôts"], ["famille-et-prestations", "Famille"], ["maison-et-logement", "Maison"], ["auto", "Auto"],
  ["achats-au-quotidien", "Achats"], ["dates-et-heures", "Dates"], ["conversions", "Conversions"], ["utilitaires", "Utilitaires"],
];
const POPULAIRES = ["/impots", "/salaire-net", "/taxes", "/hypotheque", "/pourboire"];

const carteHome = (p, cls = "card") => `<a class="${cls}" href="${p.path}" data-q="${esc(p.nom + " " + p.resume)}">${icone(ICONE_DE[p.path] || "calc")}<span><strong>${esc(p.nom)}</strong><span class="mut">${esc(p.resume)}</span></span></a>`;
const cartePop = (p) => `<a class="card pop" href="${p.path}">${icone(ICONE_DE[p.path])}<strong>${esc(p.nom)}</strong></a>`;

const homeHtml = () => `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>tu.pitonnes.ca : petits outils sans pistage</title>
<meta name="description" content="Petits outils, sans pistage : la plupart calculent dans votre navigateur et ne gardent rien.">
<link rel="canonical" href="${SITE}/">
${FAVICON_LIENS}
<style>${STYLE}${HOME_CSS}</style></head><body>${SPRITE}<main class="home">
<header class="haut">${LOGO}<div><h1>tu.pitonnes.ca</h1><p class="accroche">Pitonne, on calcule</p></div></header>
<a class="pastille" href="#vie-privee">${icone("lock")}Rien n'est gardé · Vie privée</a>
<label for="q" id="q-label" class="sr" hidden>Chercher un outil</label><input id="q" type="search" placeholder="Chercher : impôt, loyer, REER…" autocomplete="off" hidden>
<nav aria-label="Catégories"><ul class="puces">${PUCES.map(([id, nom]) => `<li><a href="#cat-${id}">${esc(nom)}</a></li>`).join("")}</ul></nav>
<p class="mut" id="vide" role="status" hidden>Aucun outil ne correspond.</p>
<section id="populaires"><h2>Les plus utilisés</h2>
<div class="grille">${POPULAIRES.map((path) => cartePop(PAGES.find((p) => p.path === path))).join("\n")}</div></section>
${CATEGORIES.map((c) => `<section data-cat="${esc(c.nom)}" id="cat-${c.id}">
<h2><a href="${catPath(c)}">${esc(c.nom)}</a></h2>
<div class="grille">${PAGES.filter((p) => p.categorie === c.id).map((p) => carteHome(p)).join("\n")}</div>
</section>`).join("\n")}
<section class="vie" id="vie-privee">
<h2>Vie privée</h2>
<p>Petits outils pratiques, sans compte, sans pistage. La plupart calculent dans votre navigateur, et rien n'est gardé.</p>
<p class="mut">Exceptions : le <a href="/lien-court">raccourcisseur de liens</a> envoie l'adresse à lyn.cx, qui la garde pour pouvoir rediriger (<a href="https://lyn.cx/conditions">conditions</a>) ; le <a href="/suggerer">chat de suggestions</a> envoie ce que vous écrivez à Bob, qui tourne sur le serveur de Ludo, puis un résumé que vous avez lu dans ntfy, chez Ludo : rien n'est gardé, et le test anti-robot est un script de Cloudflare chargé sur cette page seulement ; les pages sans JavaScript et le serveur MCP font le calcul sur le Worker de tu.pitonnes.ca, chez Cloudflare, sans rien garder.</p>
</section>
</main><script>${RECHERCHE_JS}</script></body></html>`;

const categorieHtml = (c) => `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.nom)} : outils | tu.pitonnes.ca</title>
<meta name="description" content="${esc(c.resume)} Petits outils sans pistage.">
<link rel="canonical" href="${SITE}${catPath(c)}">
${FAVICON_LIENS}
<style>${STYLE}</style></head><body><main>
<p class="mut"><a href="/">tu.pitonnes.ca</a></p>
<h1>${esc(c.nom)}</h1>
<p>${esc(c.resume)}</p>
${PAGES.filter((p) => p.categorie === c.id).map(carte).join("\n")}
<p class="mut"><a href="/">Tous les outils</a></p>
</main></body></html>`;

// null si la page n'existe pas
const pageCsp = (path) => (PAGES.find((p) => p.path === path) || {}).csp;
const pageHtml = (path) => {
  if (path === "/") return homeHtml();
  const c = catParChemin(path);
  if (c) return categorieHtml(c);
  return (PAGES.find((p) => p.path === path) || {}).html ?? null;
};

const sitemapXml = () =>
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
` +
  ["/", ...CATEGORIES.map(catPath), ...PAGES.map((p) => p.path)]
    .map((p) => `<url><loc>${SITE}${p}</loc>${LASTMOD[p] ? `<lastmod>${LASTMOD[p].date}</lastmod>` : ""}</url>\n`)
    .join("") +
  `</urlset>
`;
