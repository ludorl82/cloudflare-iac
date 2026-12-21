// Mise à jour annuelle de celi-tables.js (plafonds du CELI, règles du CELIAPP), chaque janvier.
//
// Trois pages de l'Agence du revenu du Canada, indépendantes les unes des autres, qui doivent concorder :
//   - « Cotiser à un CELI, avant de cotiser » : le tableau de tous les plafonds depuis 2009 ;
//   - « Calculer vos droits de cotisation » : le plafond de l'année, dit autrement ;
//   - « Cotiser à un CELIAPP » : 8 000 $ par année, report de 8 000 $ au plus, plafond à vie de 40 000 $.
// Les plafonds passés ne peuvent pas changer : si l'un d'eux diffère de la table, c'est un écart suspect.
import { fmtSources, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "CELI et CELIAPP";
export const fichier = "celi-tables.js";
export const principal = "avant";
export const constante = "CELI";
export const anneeDe = (T) => T.annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

const B = "https://www.canada.ca/fr/agence-revenu/services/impot/particuliers/sujets";
export const urls = () => ({
  avant: `${B}/compte-epargne-libre-impot/cotiser/avant.html`,
  calculer: `${B}/compte-epargne-libre-impot/cotiser/calculer-droits.html`,
  celiapp: `${B}/compte-epargne-libre-impot-achat-premiere-propriete/cotiser-un-celiapp.html`,
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(s);

/** { plafonds: { 2009: 5000, … } } d'après le tableau « Plafond de cotisation au CELI : Années / Plafond ». */
export function parseAvant(texte) {
  const t = norm(texte);
  const i = t.indexOf("Plafond de cotisation au CELI Années Plafond de cotisation");
  if (i < 0) return null;
  const fin = t.indexOf("Le plafond de cotisation au CELI est indexé", i), corps = t.slice(i + "Plafond de cotisation au CELI Années Plafond de cotisation".length, fin < 0 ? i + 700 : fin);
  const plafonds = {};
  for (const m of corps.matchAll(/(?:De |de )?(\d{4})(?: (?:à|et) (\d{4}))? ([\d ]+?) \$/g)) {
    const de = +m[1], a = m[2] ? +m[2] : de;
    if (a < de) return null;
    for (let y = de; y <= a; y++) plafonds[y] = n(m[3]);
  }
  return Object.keys(plafonds).length >= 10 ? { plafonds } : null;
}

/** { annee, plafond } d'après « Le plafond de cotisation à un compte d'épargne libre d'impôt (CELI) pour AAAA est de … $ ». */
export function parseCalculer(texte) {
  const m = /Le plafond de cotisation à un compte d'épargne libre d'impôt \(CELI\) pour (\d{4}) est de ([\d ]+) \$/.exec(norm(texte));
  return m ? { annee: +m[1], plafond: n(m[2]) } : null;
}

/** { annuel, report, vie } d'après la page du CELIAPP. */
export function parseCeliapp(texte) {
  const t = norm(texte);
  const a = /vos droits de participation à un CELIAPP sont de ([\d ]+) \$/.exec(t), r = /a\) ([\d ]+) \$ plus vos droits de participation à un CELIAPP reportés/.exec(t), v = /b\) ([\d ]+) \$ moins toutes vos cotisations/.exec(t);
  return a && r && v ? { annuel: n(a[1]), report: n(r[1]), vie: n(v[1]) } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    avant: await essai("ARC, plafonds du CELI", async () => parseAvant(await texte(u.avant))),
    calculer: await essai("ARC, calcul des droits de cotisation", async () => parseCalculer(await texte(u.calculer))),
    celiapp: await essai("ARC, CELIAPP", async () => parseCeliapp(await texte(u.celiapp))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { avant: parseAvant(r("celi-avant.txt")), calculer: parseCalculer(r("celi-calculer.txt")), celiapp: parseCeliapp(r("celiapp-cotiser.txt")), erreurs: [] };
}

export function candidat(sources, precedent, annee, jour) {
  const plafonds = {};
  Object.keys(sources.avant.plafonds).sort().forEach((y) => (plafonds[y] = sources.avant.plafonds[y]));
  return { annee, verifie: jour, plafonds, celiapp: { annuel: (sources.celiapp || precedent.celiapp).annuel, report: (sources.celiapp || precedent.celiapp).report, vie: (sources.celiapp || precedent.celiapp).vie, depuis: precedent.celiapp.depuis }, source: precedent.source };
}

export function controler({ sources, candidat: c, precedent: p, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { avant, calculer, celiapp } = sources;
  if (!avant) raisons.push("source officielle illisible : tableau des plafonds du CELI de l'ARC (mise en page changée ?)");
  if (!calculer) raisons.push("source officielle illisible : page « calculer vos droits de cotisation » de l'ARC (mise en page changée ?)");
  if (!celiapp) raisons.push("source officielle illisible : page du CELIAPP de l'ARC (mise en page changée ?)");
  if (!avant || !calculer || !celiapp) return { raisons, avertissements, recoupes, nonRecoupes };
  const pl = avant.plafonds, annees = Object.keys(pl).map(Number).sort((a, b) => a - b);
  if (annees[0] !== 2009 || annees.some((y, i) => y !== 2009 + i)) raisons.push(`le tableau des plafonds doit couvrir chaque année depuis 2009 sans trou (lu : ${annees[0]} à ${annees[annees.length - 1]})`);
  if (!pl[annee]) raisons.push(`le tableau de l'ARC n'a pas encore le plafond de ${annee} (dernier : ${annees[annees.length - 1]})`);
  if (calculer.annee !== annee) raisons.push(`la page « calculer vos droits » est pour ${calculer.annee}, pas ${annee}`);
  else if (calculer.plafond === pl[annee]) recoupes.push(`plafond de ${annee} : le tableau et la page « calculer vos droits » donnent ${calculer.plafond} $`);
  else raisons.push(`écart suspect : plafond de ${annee} ${pl[annee]} $ (tableau) ≠ ${calculer.plafond} $ (page « calculer vos droits »)`);
  for (const y of Object.keys(p.plafonds)) if (pl[y] !== p.plafonds[y]) raisons.push(`écart suspect : le plafond passé de ${y} était ${p.plafonds[y]} $ dans la table, l'ARC dit ${pl[y]} $`);
  if (!raisons.some((r) => /plafond passé/.test(r))) recoupes.push(`les ${Object.keys(p.plafonds).length} plafonds déjà dans la table sont inchangés`);
  for (const y of annees) {
    if (pl[y] % 500 !== 0) raisons.push(`le plafond de ${y} (${pl[y]} $) n'est pas arrondi au 500 $ près`);
    if (y > 2009 && y !== 2015 && y !== 2016 && pl[y] < pl[y - 1]) raisons.push(`le plafond de ${y} (${pl[y]} $) est plus bas que celui de ${y - 1}`);
  }
  if (p.plafonds[annee - 1] !== undefined && pl[annee] !== undefined && (pl[annee] < p.plafonds[annee - 1] || pl[annee] > p.plafonds[annee - 1] + 1000)) raisons.push(`écart suspect : plafond ${p.plafonds[annee - 1]} → ${pl[annee]} $ (attendu une hausse de 0 à 1 000 $)`);
  for (const k of ["annuel", "report", "vie"]) if (celiapp[k] !== p.celiapp[k]) raisons.push(`écart suspect : règle du CELIAPP « ${k} » ${p.celiapp[k]} $ → ${celiapp[k]} $ (la loi ne les indexe pas : à confirmer)`);
  if (!raisons.some((r) => /CELIAPP/.test(r))) recoupes.push("règles du CELIAPP (8 000 $ par année, report de 8 000 $, plafond à vie de 40 000 $) inchangées");
  nonRecoupes.push("CELIAPP : une seule page de l'ARC lisible ; l'âge (18 à 71 ans) et les conditions de première propriété ne sont pas lus");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const pl = Object.keys(T.plafonds).sort().map((y) => `${y}: ${T.plafonds[y]}`).join(", ");
  const a = T.celiapp;
  return `/**
 * Plafonds du CELI (compte d'épargne libre d'impôt) et règles du CELIAPP pour /celi : mis à jour chaque
 * janvier par maj/maj.mjs (voir maj/README.md), à partir de pages officielles de l'Agence du revenu du
 * Canada qui doivent concorder ; on peut aussi l'éditer à la main (même format), puis lancer
 * \`node live/workers/telepitpit/test-tables.mjs\`. Constante globale du Worker : \`CELI\`.
 */
const CELI = {
  annee: ${T.annee},
  verifie: ${JSON.stringify(T.verifie)},
  plafonds: { ${pl} },
  celiapp: { annuel: ${a.annuel}, report: ${a.report}, vie: ${a.vie}, depuis: ${a.depuis} },
  source: ${fmtSources(T.source)},
};
`;
}
