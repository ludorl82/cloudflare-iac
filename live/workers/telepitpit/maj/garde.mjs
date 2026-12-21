// Mise à jour annuelle de garde-tables.js (crédit d'impôt du Québec pour frais de garde, tarif des CPE), chaque janvier.
//
// Revenu Québec publie le barème des taux du crédit mais refuse les robots : on ne le lit pas, on ne le contourne
// pas. Les paliers et les plafonds viennent du guide des mesures fiscales de la Chaire en fiscalité et en finances
// publiques de l'Université de Sherbrooke (qui donne l'année précédente ET l'année courante côte à côte), recoupés avec :
//   - la table actuelle (la colonne de l'année précédente du guide doit être la table en place) ;
//   - le taux d'indexation officiel de Retraite Québec (les paliers et les plafonds doivent avoir été indexés de ce taux) ;
//   - Québec.ca pour le tarif quotidien de la contribution réduite.
import { arr, fmtSources, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "Frais de garde";
export const fichier = "garde-tables.js";
export const principal = "cffp";
export const constante = "GARDE";
export const anneeDe = (T) => T.annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  cffp: "https://cffp.recherche.usherbrooke.ca/outils-ressources/guide-mesures-fiscales/credit-impot-frais-garde-enfants/",
  cpe: "https://www.quebec.ca/famille-et-soutien-aux-personnes/enfance/garderies-et-services-de-garde/tarifs",
  retraite: "https://www.retraitequebec.gouv.qc.ca/fr/montants-prestations-et-donnees-base",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(String(s).replace(/\$/g, ""));
const cellules = (tr) => [...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => norm(htmlTexte(m[1])));
const lignes = (table) => [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map((m) => cellules(m[0]));

/** Une colonne du barème : lignes [de, a, taux] → { paliers: [[a, taux]…], tauxMin, avertissements }. Une coquille dans la colonne « sans excédent » est corrigée d'après la ligne suivante. */
function palier(rows, c0, annee, avertissements) {
  const L = rows.map((r) => ({ de: r[c0] === "-" ? 0 : n(r[c0]), a: /^\d/.test(r[c0 + 1] || "") ? n(r[c0 + 1]) : null, taux: n(r[c0 + 2]) / 100 }));
  const paliers = [];
  for (let i = 0; i < L.length - 1; i++) {
    let a = L[i].a;
    if (a !== L[i + 1].de) {
      avertissements.push(`coquille probable dans la source (année ${annee}) : palier à ${L[i].taux * 100} % jusqu'à ${a} $, la ligne suivante commence à ${L[i + 1].de} $ : lu ${L[i + 1].de} $`);
      a = L[i + 1].de;
    }
    paliers.push([a, Math.round(L[i].taux * 1e4) / 1e4]);
  }
  return { paliers, tauxMin: Math.round(L[L.length - 1].taux * 1e4) / 1e4 };
}

/** Guide du CFFP : { annees: [A, B], A: {paliers, tauxMin, plafonds}, B: {…}, ageMax, avertissements } ; null si illisible. */
export function parseCffp(html) {
  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => lignes(m[0]));
  const bareme = tables.find((t) => t.some((r) => /Paramètres du crédit d'impôt remboursable pour frais de garde/.test(r[0] || "")));
  const plaf = tables.find((t) => t.some((r) => /Enfant admissible/.test(r[0] || "")) && t.some((r) => /moins de 7 ans/.test(r[0] || "")));
  if (!bareme || !plaf) return null;
  const entete = bareme.find((r) => /^Année d'imposition \d{4}$/.test(r[0]));
  if (!entete) return null;
  const A = +entete[0].slice(-4), Bn = +entete[3].slice(-4);
  const corps = bareme.filter((r) => r.length >= 6 && (r[0] === "-" || /^\d[\d ]*$/.test(r[0])) && /^\d+$/.test(r[2]));
  if (corps.length < 3) return null;
  const avertissements = [], a = palier(corps, 0, A, avertissements), b = palier(corps, 3, Bn, avertissements);
  const annee = plaf.find((r) => r[1] === String(A) && r[2] === String(Bn));
  if (!annee) return null;
  const lig = (re) => plaf.find((r) => re.test(r[0]));
  const val = (r, k) => n(r[k]);
  const hand = lig(/déficience grave/), m7 = lig(/moins de 7 ans/), autre = lig(/tout autre enfant/);
  if (!hand || !m7 || !autre) return null;
  const age = /l'âge de 16 ans[^.]*sera abaissé à (\d+) ans/.exec(norm(htmlTexte(html)));
  return {
    annees: [A, Bn],
    [A]: { ...a, plafonds: { moins7: val(m7, 1), autre: val(autre, 1), handicap: val(hand, 1) } },
    [Bn]: { ...b, plafonds: { moins7: val(m7, 2), autre: val(autre, 2), handicap: val(hand, 2) } },
    ageMax: age ? +age[1] : null,
    avertissements,
  };
}

/** Québec.ca : { annee, tarif } d'après « Pour AAAA, le tarif quotidien en service de garde subventionné est fixé à X $ ». */
export function parseCpe(texte) {
  const m = /Pour (\d{4}), le tarif quotidien en service de garde subventionné est fixé à ([\d,]+) \$/.exec(norm(texte));
  return m ? { annee: +m[1], tarif: n(m[2]) } : null;
}

/** Retraite Québec : { annee, taux (en %) } d'après « Taux d'indexation des prestations au 1er janvier AAAA X % ». */
export function parseIndexation(texte) {
  const m = /Taux d'indexation des prestations au 1 ?er janvier (\d{4}) ([\d,]+) %/.exec(norm(texte));
  return m ? { annee: +m[1], taux: n(m[2]) } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  return {
    cffp: await essai("CFFP, crédit d'impôt pour frais de garde", async () => parseCffp(await lecteur(u.cffp))),
    cpe: await essai("Québec.ca, tarif de la contribution réduite", async () => parseCpe(htmlTexte(await lecteur(u.cpe)))),
    indexation: await essai("Retraite Québec, taux d'indexation", async () => parseIndexation(htmlTexte(await lecteur(u.retraite)))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { cffp: parseCffp(r("garde-cffp-extrait.html")), cpe: parseCpe(r("garde-cpe-tarifs.txt")), indexation: parseIndexation(r("rq-allocation-famille.txt")), erreurs: [] };
}

export function candidat(sources, precedent, annee, jour) {
  const c = sources.cffp[annee] || precedent; // si le guide n'est pas pour cette année, le contrôle refuse : on garde la table actuelle
  return { annee, verifie: jour, paliers: c.paliers, tauxMin: c.tauxMin, plafonds: c.plafonds, ageMax: sources.cffp.ageMax || precedent.ageMax, cpe: { tarifJour: sources.cpe ? sources.cpe.tarif : precedent.cpe.tarifJour }, source: precedent.source };
}

export function controler({ sources, candidat: k, precedent: p, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { cffp, cpe, indexation } = sources;
  if (!cffp) raisons.push("source illisible : guide des mesures fiscales du CFFP, crédit pour frais de garde (mise en page changée ?)");
  if (!cpe) raisons.push("source officielle illisible : tarifs des services de garde de Québec.ca");
  if (!cffp || !cpe) return { raisons, avertissements, recoupes, nonRecoupes };
  const [A, B] = cffp.annees;
  if (B !== annee) raisons.push(`le guide du CFFP donne les paramètres de ${A} et ${B}, pas ${annee} (pas encore mis à jour ?)`);
  if (cpe.annee !== annee) raisons.push(`Québec.ca donne le tarif de ${cpe.annee}, pas ${annee}`);
  if (B !== annee) return { raisons, avertissements, recoupes, nonRecoupes };
  avertissements.push(...cffp.avertissements);
  const a = cffp[A], b = cffp[B];
  // 1. la structure : paliers croissants, taux décroissants entre 78 % et 67 %
  if (!(b.paliers.every((x, i) => i === 0 || x[0] > b.paliers[i - 1][0]) && b.paliers.every((x, i) => i === 0 || x[1] < b.paliers[i - 1][1]) && b.tauxMin < b.paliers[b.paliers.length - 1][1])) raisons.push("les paliers du crédit doivent avoir des seuils croissants et des taux décroissants");
  if (b.paliers.length !== a.paliers.length || b.paliers.length !== p.paliers.length) raisons.push(`nombre de paliers ${p.paliers.length} → ${b.paliers.length} : changement de structure à confirmer`);
  // 2. les taux ne changent pas d'une année à l'autre sans loi : tout changement est un écart suspect
  if (b.tauxMin !== a.tauxMin || b.paliers.some((x, i) => a.paliers[i] && x[1] !== a.paliers[i][1])) raisons.push("un taux du crédit diffère entre l'année précédente et l'année courante du guide : écart suspect, à confirmer");
  if (b.tauxMin !== p.tauxMin || b.paliers.some((x, i) => p.paliers[i] && x[1] !== p.paliers[i][1])) raisons.push("un taux du crédit diffère de la table actuelle : écart suspect, à confirmer");
  // 3. la colonne de l'année précédente = la table actuelle (sinon : un cycle raté ou une table éditée)
  if (p.annee === annee - 1) {
    const idem = JSON.stringify(a.paliers) === JSON.stringify(p.paliers) && JSON.stringify(a.plafonds) === JSON.stringify(p.plafonds);
    if (idem) recoupes.push(`la colonne de ${A} du guide du CFFP est la table actuelle (paliers et plafonds)`);
    else raisons.push(`écart suspect : la colonne de ${A} du guide du CFFP n'est pas la table actuelle`);
  } else if (p.annee === annee) {
    const idem = JSON.stringify(b.paliers) === JSON.stringify(p.paliers) && JSON.stringify(b.plafonds) === JSON.stringify(p.plafonds);
    if (idem) recoupes.push(`les paramètres de ${annee} du guide du CFFP sont la table actuelle`);
  }
  // 4. l'indexation : chaque seuil et chaque plafond de l'année est celui de l'année précédente indexé du taux officiel,
  //    arrondi au 5 $ près (c'est la règle de Revenu Québec : tous les montants 2025 → 2026 y satisfont à 5 $ près)
  const paires = [...b.paliers.map((x, i) => [`palier ${i + 1}`, a.paliers[i][0], x[0]]), ...["moins7", "autre", "handicap"].map((k) => [`plafond « ${k} »`, a.plafonds[k], b.plafonds[k]])];
  if (indexation && indexation.annee === annee) {
    const f = 1 + indexation.taux / 100;
    if (indexation.taux < 0 || indexation.taux > 6) raisons.push(`taux d'indexation officiel de ${indexation.taux} % hors de la fenêtre 0 à 6 % : à confirmer`);
    for (const [k, anc, nv] of paires) if (Math.abs(nv - anc * f) > 5.01) raisons.push(`écart suspect : ${k} ${anc} → ${nv} $ ; indexé de ${indexation.taux} % (taux officiel de Retraite Québec), on attend ${arr(anc * f, 1)} $ à 5 $ près`);
    if (!raisons.some((r) => /indexé de/.test(r))) recoupes.push(`${paires.length} seuils et plafonds = ceux de l'an dernier indexés de ${indexation.taux} % (taux officiel de Retraite Québec), à 5 $ près`);
  } else {
    for (const [k, anc, nv] of paires) if (nv / anc < 1 || nv / anc > 1.06) raisons.push(`écart suspect : ${k} ${anc} → ${nv} $ (indexation de ${arr((nv / anc - 1) * 100, 2)} %, attendu 0 à 6 %)`);
    nonRecoupes.push(`taux d'indexation officiel de ${annee} : Retraite Québec ne le donne pas pour cette année ; seuils et plafonds seulement bornés à 0 à 6 %`);
  }
  // 5. le tarif des CPE : hausse plausible
  const r = cpe.tarif / p.cpe.tarifJour;
  if (p.annee < annee && (r < 1 || r > 1.12)) raisons.push(`écart suspect : contribution réduite ${p.cpe.tarifJour} $ → ${cpe.tarif} $ (${arr((r - 1) * 100, 1)} %, attendu 0 à 12 %)`);
  else if (p.annee === annee && cpe.tarif !== p.cpe.tarifJour) raisons.push(`écart suspect : contribution réduite ${p.cpe.tarifJour} $ → ${cpe.tarif} $ en cours d'année (le tarif change chaque 1er janvier) : à confirmer`);
  else recoupes.push(`tarif quotidien de la contribution réduite : ${cpe.tarif} $ (Québec.ca)`);
  // 6. l'âge
  if (cffp.ageMax !== null && cffp.ageMax !== p.ageMax) raisons.push(`l'âge limite de l'enfant admissible est ${cffp.ageMax} ans dans le guide, ${p.ageMax} ans dans la table : à confirmer`);
  nonRecoupes.push("barème des taux du crédit (Revenu Québec) : Revenu Québec refuse les robots, non lu ; le guide du CFFP est la seule source lisible des paliers (recoupé avec la table et l'indexation)");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const pal = T.paliers.map((x) => `[${x[0]}, ${x[1]}]`).join(", "), p = T.plafonds;
  return `/**
 * Frais de garde pour /frais-de-garde : crédit d'impôt remboursable du Québec pour frais de garde d'enfants
 * (taux selon le revenu familial, plafonds de frais) et contribution réduite des services de garde
 * subventionnés (CPE). Mis à jour chaque janvier par maj/maj.mjs (voir maj/README.md) ; on peut aussi
 * l'éditer à la main (même format), puis lancer \`node live/workers/telepitpit/test-tables.mjs\`.
 * Constante globale du Worker : \`GARDE\`.
 *
 * paliers : [revenu familial maximal du palier, taux du crédit] ; au-delà du dernier, \`tauxMin\`.
 * Revenu Québec, qui publie le barème, refuse les robots : les paliers viennent du guide des mesures
 * fiscales de la Chaire en fiscalité et en finances publiques de l'Université de Sherbrooke, recoupé
 * avec l'indexation de Retraite Québec (voir maj/garde.mjs).
 */
const GARDE = {
  annee: ${T.annee},
  verifie: ${JSON.stringify(T.verifie)},
  paliers: [${pal}],
  tauxMin: ${T.tauxMin},
  plafonds: { moins7: ${p.moins7}, autre: ${p.autre}, handicap: ${p.handicap} },
  ageMax: ${T.ageMax}, // enfant admissible : moins de ${T.ageMax} ans à un moment de l'année (16 ans avant 2026)
  cpe: { tarifJour: ${T.cpe.tarifJour} }, // $ par jour, contribution réduite, indexée chaque 1er janvier
  source: ${fmtSources(T.source)},
};
`;
}
