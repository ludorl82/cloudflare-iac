// Mise à jour annuelle de ae-tables.js (assurance-emploi : taux de prestation, maximum assurable, prestation maximale), chaque janvier.
//
// Service Canada publie : « 55 % de la rémunération hebdomadaire moyenne assurable », « le maximum de la rémunération annuelle
// assurable est de X $ », « un montant maximal de Y $ par semaine ». Contrôles croisés :
//   - Y = 55 % × X ÷ 52, à 1 $ près (la prestation maximale publiée est le maximum assurable dit autrement) ;
//   - X = le maximum assurable de l'ARC (page des cotisations d'AE, une autre source) et de la table d'impôt.
import { arr, htmlTexte, lire, nombreFr } from "./lib.mjs";
import * as I from "./impots.mjs";

export const nom = "Assurance-emploi";
export const fichier = "ae-tables.js";
export const principal = "montant";
export const constante = "AE";
export const anneeDe = (T) => T.annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = (annee) => ({
  montant: "https://www.canada.ca/fr/services/prestations/ae/assurance-emploi-reguliere/montant-prestation.html",
  arc: I.urlsImpots(annee).ae,
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(String(s).replace(/\$/g, ""));

/** { taux, annee, maximumAssurable, maximumHebdo } d'après la page des prestations. */
export function parseMontant(texte) {
  const t = norm(texte), m = /s'établit à (\d+) % de la rémunération hebdomadaire moyenne assurable , jusqu'à concurrence d'un montant maximal\. Depuis le 1 ?er janvier (\d{4}), le maximum de la rémunération annuelle assurable est de ([\d ]+) \$\. Cela signifie que vous pouvez recevoir un montant maximal de ([\d ]+) \$ par semaine/.exec(t.replace(/assurable ,/g, "assurable ,"));
  return m ? { taux: +m[1] / 100, annee: +m[2], maximumAssurable: n(m[3]), maximumHebdo: n(m[4]) } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(annee), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  return {
    montant: await essai("Service Canada, montant des prestations d'AE", async () => parseMontant(htmlTexte(await lecteur(u.montant)))),
    arc: await essai("ARC, taux et maximums de l'AE", async () => I.parseAe(await lecteur(u.arc), annee)),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier, annee = 2026) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { montant: parseMontant(r("ae-montant.txt")), arc: I.parseAe(r("cra-ae-taux.html"), annee), erreurs: [] };
}

export function candidat(sources, precedent, annee, jour) {
  const m = sources.montant;
  return { annee, verifie: jour, taux: m.taux, maximumAssurable: m.maximumAssurable, maximumHebdo: m.maximumHebdo, source: precedent.source };
}

export function controler({ sources, precedent: p, annee, contexte = {} }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { montant: m, arc } = sources;
  if (!m) { raisons.push("source officielle illisible : page des prestations d'assurance-emploi de Service Canada (mise en page changée ?)"); return { raisons, avertissements, recoupes, nonRecoupes }; }
  if (m.annee !== annee) { raisons.push(`la page de Service Canada donne le maximum assurable depuis janvier ${m.annee}, pas ${annee} (pas encore mise à jour ?)`); return { raisons, avertissements, recoupes, nonRecoupes }; }
  if (Math.abs((m.maximumAssurable * m.taux) / 52 - m.maximumHebdo) <= 1) recoupes.push(`prestation maximale ${m.maximumHebdo} $ = ${m.taux * 100} % × ${m.maximumAssurable} $ ÷ 52 (${arr((m.maximumAssurable * m.taux) / 52, 2)} $), à 1 $ près`);
  else raisons.push(`écart suspect : prestation maximale ${m.maximumHebdo} $ ≠ ${m.taux * 100} % × ${m.maximumAssurable} $ ÷ 52 = ${arr((m.maximumAssurable * m.taux) / 52, 2)} $`);
  if (arc && arc.fed) { if (arc.fed.mie === m.maximumAssurable) recoupes.push(`maximum assurable ${m.maximumAssurable} $ = celui de la page des cotisations d'AE de l'ARC`); else raisons.push(`écart suspect : maximum assurable ${m.maximumAssurable} $ (Service Canada) ≠ ${arc.fed.mie} $ (ARC)`); }
  else raisons.push("source officielle illisible : page des taux et maximums d'AE de l'ARC");
  const I = contexte.IMPOTS;
  if (I && I.cotisations) { if (I.annee === annee) { if (I.cotisations.ae.max === m.maximumAssurable) recoupes.push("maximum assurable = celui de la table d'impôt"); else raisons.push(`écart suspect : maximum assurable ${m.maximumAssurable} $ ≠ ${I.cotisations.ae.max} $ (table d'impôt)`); } else nonRecoupes.push(`table d'impôt de ${I.annee} (pas ${annee}) : pas encore mise à jour, pas de recoupement`); }
  if (m.taux !== p.taux) raisons.push(`écart suspect : taux de prestation ${p.taux * 100} % → ${m.taux * 100} % (fixé par la loi : à confirmer)`);
  if (p.annee < annee) { const r = m.maximumAssurable / p.maximumAssurable; if (r < 1 || r > 1.08) raisons.push(`écart suspect : maximum assurable ${p.maximumAssurable} → ${m.maximumAssurable} $ (${arr((r - 1) * 100, 1)} %, attendu 0 à 8 %)`); }
  nonRecoupes.push("nombre de semaines de prestations (14 à 45) et supplément familial : non lus (non calculés par l'outil)");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  return `/**
 * Assurance-emploi (prestations régulières) pour /assurance-emploi : taux de prestation, maximum de la
 * rémunération annuelle assurable et prestation hebdomadaire maximale. Mis à jour chaque janvier par
 * maj/maj.mjs (voir maj/README.md) ; on peut aussi l'éditer à la main (même format), puis lancer
 * \`node live/workers/telepitpit/test-tables-quebec.mjs\`. Constante globale du Worker : \`AE\`.
 * \`maximumHebdo\` : la prestation maximale que publie Service Canada (le maximum assurable × le taux ÷ 52, arrondi).
 */
const AE = {
  annee: ${T.annee},
  verifie: ${JSON.stringify(T.verifie)},
  taux: ${T.taux},
  maximumAssurable: ${T.maximumAssurable},
  maximumHebdo: ${T.maximumHebdo},
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
