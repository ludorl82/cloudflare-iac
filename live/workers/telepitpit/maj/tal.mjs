// Mise à jour annuelle de tal-tables.js (pourcentages du Tribunal administratif du logement), chaque janvier.
//
// Le TAL publie, pour les avis de modification de bail donnés à compter du 1er janvier 2026, un tableau à deux colonnes
// (l'année précédente et l'année) : pourcentage de base, pourcentage pour les services rattachés à la personne,
// dépenses d'immobilisation. La page du TAL est la source ; l'avis de janvier 2026 de Québec.ca (dont l'adresse change chaque
// année) la recoupe tant que la table est celle de 2026. La colonne de l'année précédente doit être la table actuelle.
// La loi dit aussi que les pourcentages ne servent qu'au Tribunal : l'outil le répète. Rien n'est lu chez Revenu Québec.
import { arr, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "Pourcentages du TAL";
export const fichier = "tal-tables.js";
export const principal = "tal";
export const constante = "TAL";
export const anneeDe = (T) => T.annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  tal: "https://www.tal.gouv.qc.ca/fr/reconduction-du-bail-et-fixation-de-loyer/pourcentages-applicables-aux-criteres-de-fixation-de-loyer",
  avis2026: "https://www.quebec.ca/nouvelles/actualites/details/pourcentages-applicables-2026-quelques-precisions-importantes-68210",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(s);

/** Page du TAL : { annees: [A, B], A: { base, services, immobilisation }, B: {…} } (pourcentages en fractions). */
export function parseTal(texte) {
  const m = /Demandes dont l'avis de modification de bail a été donné à compter du 1 ?er janvier (\d{4}) Composantes du loyer (\d{4}) (\d{4}) Pourcentage de base pour le loyer ([\d,]+) % ([\d,]+) % Pourcentage applicable à la partie du loyer relative aux services rattachés à la personne même du locataire ([\d,]+) % ([\d,]+) % Dépenses d'immobilisation ([\d,]+) % ([\d,]+) %/.exec(norm(texte));
  if (!m) return null;
  const f = (s) => Math.round(n(s) * 10) / 1000;
  return { debut: +m[1], annees: [+m[2], +m[3]], [m[2]]: { base: f(m[4]), services: f(m[6]), immobilisation: f(m[8]) }, [m[3]]: { base: f(m[5]), services: f(m[7]), immobilisation: f(m[9]) } };
}

/** Avis de Québec.ca : { [annee]: { base, services } } d'après « Tableau 1 : … » et « Tableau 2 : … ». */
export function parseAvis(texte) {
  const t = norm(texte), out = {};
  for (const m of t.matchAll(/Tableau \d : Pourcentages applicables Composantes du loyer (\d{4}) Pourcentage de base pour le loyer ([\d,]+) % Pourcentage applicable à la partie du loyer relative aux services rattachés à la personne même du locataire ([\d,]+) %/g)) out[m[1]] = { base: Math.round(n(m[2]) * 10) / 1000, services: Math.round(n(m[3]) * 10) / 1000 };
  return Object.keys(out).length ? out : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  return {
    tal: await essai("TAL, pourcentages applicables", async () => parseTal(htmlTexte(await lecteur(u.tal)))),
    avis: await essai("Québec.ca, avis du TAL de janvier 2026", async () => parseAvis(htmlTexte(await lecteur(u.avis2026)))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { tal: parseTal(r("tal-pourcentages.txt")), avis: parseAvis(r("tal-avis-2026.txt")), erreurs: [] };
}

const periode = (annee, v) => ({ annee, debut: `${annee}-04-02`, fin: `${annee + 1}-04-01`, base: v.base, services: v.services, immobilisation: v.immobilisation });

export function candidat(sources, precedent, annee, jour) {
  const t = sources.tal, B = t[annee], A = t[annee - 1];
  const periodes = B && A ? [periode(annee, B), periode(annee - 1, A)] : precedent.periodes;
  return { annee, verifie: jour, periodes, source: precedent.source };
}

export function controler({ sources, precedent: p, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { tal, avis } = sources;
  if (!tal) { raisons.push("source officielle illisible : page des pourcentages du TAL (mise en page changée ?)"); return { raisons, avertissements, recoupes, nonRecoupes }; }
  const [a, b] = tal.annees;
  if (b !== annee) { raisons.push(`la page du TAL donne les pourcentages de ${a} et ${b}, pas ${annee} (pas encore mise à jour ?)`); return { raisons, avertissements, recoupes, nonRecoupes }; }
  const A = tal[a], B = tal[b];
  for (const [k, v] of [["base", B.base], ["services", B.services], ["immobilisation", B.immobilisation]]) {
    const max = k === "base" ? 0.08 : 0.12;
    if (!(v >= 0 && v <= max)) raisons.push(`écart suspect : pourcentage « ${k} » de ${b} ${arr(v * 100, 1)} % hors de la fenêtre 0 à ${max * 100} %`);
  }
  if (B.immobilisation !== p.periodes[0].immobilisation) raisons.push(`écart suspect : pourcentage des dépenses d'immobilisation ${p.periodes[0].immobilisation * 100} % → ${B.immobilisation * 100} % (fixé par le règlement : à confirmer)`);
  const prec = p.periodes.find((x) => x.annee === a);
  if (prec) {
    if (["base", "services", "immobilisation"].every((k) => prec[k] === A[k])) recoupes.push(`la colonne de ${a} de la page du TAL est la table actuelle`);
    else raisons.push(`écart suspect : la colonne de ${a} de la page du TAL (${JSON.stringify(A)}) n'est pas la table actuelle`);
  }
  if (p.annee === annee) { const cur = p.periodes.find((x) => x.annee === b); if (cur && ["base", "services", "immobilisation"].every((k) => cur[k] === B[k])) recoupes.push(`la colonne de ${b} de la page du TAL est la table actuelle`); else if (cur) raisons.push(`écart suspect : les pourcentages de ${b} de la page du TAL ne sont pas ceux de la table`); }
  if (avis && avis[b] && avis[a]) {
    if (avis[b].base === B.base && avis[b].services === B.services && avis[a].base === A.base && avis[a].services === A.services) recoupes.push(`l'avis du TAL repris par Québec.ca (janvier 2026) donne les mêmes pourcentages de ${a} et ${b}`);
    else raisons.push(`écart suspect : l'avis du TAL repris par Québec.ca ne donne pas les mêmes pourcentages que la page du TAL (${JSON.stringify(avis)})`);
  } else nonRecoupes.push(`avis de janvier ${b} du TAL repris par Québec.ca : son adresse change chaque année, non lu ; la page du TAL est la seule source de ${b}`);
  nonRecoupes.push("règlement sur les critères de fixation de loyer (LégisQuébec refuse les robots) : la méthode de calcul des suppléments (taxes, assurances, immobilisations) n'est pas lue");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const l = T.periodes.map((x) => `    { annee: ${x.annee}, debut: ${JSON.stringify(x.debut)}, fin: ${JSON.stringify(x.fin)}, base: ${x.base}, services: ${x.services}, immobilisation: ${x.immobilisation} },`).join("\n");
  return `/**
 * Pourcentages du Tribunal administratif du logement (TAL) pour /loyer : mis à jour chaque janvier par
 * maj/maj.mjs (voir maj/README.md), à partir de deux publications officielles qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer \`node live/workers/telepitpit/test-tables-quebec.mjs\`.
 * Constante globale du Worker : \`TAL\`. Méthode en vigueur pour les avis de modification de bail donnés à
 * compter du 1er janvier 2026. \`periodes\` : le bail renouvelé commence dans [debut, fin] ; \`base\` : pourcentage de
 * base (IPC du Québec, moyenne sur trois ans) ; \`services\` : pourcentage pour la partie du loyer qui paie des
 * services rattachés à la personne même du locataire ; \`immobilisation\` : pourcentage des dépenses d'immobilisation.
 */
const TAL = {
  annee: ${T.annee},
  verifie: ${JSON.stringify(T.verifie)},
  periodes: [
${l}
  ],
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
