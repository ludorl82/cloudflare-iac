// Mise à jour annuelle de bienvenue-tables.js (droits de mutation, « taxe de bienvenue », chaque 1er janvier).
//
// Sources officielles lisibles par un programme, qui doivent concorder :
//   - Québec.ca (ministère des Affaires municipales) : les deux seuils de base de l'exercice ;
//   - la Ville de Montréal : sa grille de l'exercice (ses deux premiers seuils sont ceux de la province) ;
//   - Québec.ca, avis de juillet : le taux d'indexation du prochain exercice (Gazette officielle) et les deux
//     nouveaux seuils, qui doivent redonner ceux de la table ;
//   - Québec.ca, annonce du crédit d'impôt pour l'accès à la propriété (première habitation).
// Revenu Québec, qui détaille les conditions du crédit, refuse les robots : il n'est pas lu.
import { arr, fmtSources, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "Taxe de bienvenue";
export const fichier = "bienvenue-tables.js";
export const principal = "quebec";
export const constante = "BIENVENUE";
export const anneeDe = (T) => T.exercice;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  quebec: "https://www.quebec.ca/gouvernement/gestion-municipale/finances-fiscalite-municipales/fiscalite/droits-mutations-immobilieres",
  montreal: "https://montreal.ca/articles/comment-sont-calcules-les-droits-sur-les-mutations-immobilieres-9279",
  indexation: "https://www.quebec.ca/nouvelles/actualites/details/montants-permettant-detablir-les-tranches-de-la-base-dimposition-des-droits-sur-les-mutations-immobilieres-exercice-2027-72131",
  credit: "https://www.quebec.ca/nouvelles/actualites/details/le-gouvernement-agit-pour-aider-les-acheteurs-dune-premiere-habitation-69812",
});

const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(s);

/** Québec.ca : { exercice, seuils: [a, b] } d'après « pour l'exercice financier AAAA, les taux suivants : … ». */
export function parseQuebec(texte) {
  const t = norm(texte);
  const m = /pour l'exercice financier (\d{4}), les taux suivants : 0,5 % sur les premiers ([\d ]+) \$; 1,0 % sur la tranche de [\d ,]+ \$ à ([\d ]+) \$; 1,5 % sur la tranche qui excède ([\d ]+) \$/.exec(t);
  if (!m || n(m[3]) !== n(m[4])) return null;
  return { exercice: +m[1], seuils: [n(m[2]), n(m[3])] };
}

/** Ville de Montréal : { annee, tranches: [[plafond | null, taux], …] } (première grille de la page : celle de l'année courante). */
export function parseMontreal(texte) {
  const t = norm(texte);
  const h = /seuils applicables à partir du 1 ?er janvier (\d{4}) sont les suivants : Tranche de la base d'imposition \d{4} Taux (.*?) Exemple de calcul/.exec(t);
  if (!h) return null;
  const corps = h[2];
  const premier = /^Jusqu'à ([\d ]+?) \$ ([\d,]+) %/.exec(corps);
  if (!premier) return null;
  const tranches = [[n(premier[1]), n(premier[2]) / 100]];
  let reste = corps.slice(premier[0].length), bas = n(premier[1]);
  for (;;) {
    const x = /^ ?([\d ]+?) \$ à ([\d ]+?) \$ ([\d,]+) %/.exec(reste);
    if (!x) break;
    if (n(x[1]) !== bas) return null; // les tranches doivent se suivre
    tranches.push([n(x[2]), n(x[3]) / 100]);
    bas = n(x[2]);
    reste = reste.slice(x[0].length);
  }
  const dernier = /^ ?À partir de ([\d ]+?) \$ ([\d,]+) %/.exec(reste);
  if (!dernier || n(dernier[1]) !== bas) return null;
  tranches.push([null, n(dernier[2]) / 100]);
  return { annee: +h[1], tranches: tranches.map(([p, r]) => [p, Math.round(r * 1e6) / 1e6]) };
}

/** Québec.ca, avis de juillet : { exercice, taux (en %), avant: [a, b], apres: [a, b] }. */
export function parseIndexation(texte) {
  const t = norm(texte);
  const m = /exercice financier municipal de (\d{4}), le taux d'augmentation[^%]*? est de ([\d,]+) %\. Pour cet exercice, les montants[^$]*? passent respectivement de ([\d ]+) \$ à ([\d ]+) \$ et de ([\d ]+) \$ à ([\d ]+) \$/.exec(t);
  return m ? { exercice: +m[1], taux: n(m[2]), avant: [n(m[3]), n(m[5])], apres: [n(m[4]), n(m[6])] } : null;
}

/** Québec.ca, annonce du crédit : { maximum, exoneration, taux, plafondTranche, depuis }. */
export function parseCredit(texte) {
  const t = norm(texte);
  const m = /rembourser jusqu'à ([\d ]+) \$ des droits de mutation payés pour une première habitation, et ce, rétroactivement au 1 ?er janvier (\d{4})\. Concrètement, les acheteurs auront droit au plein remboursement des premiers ([\d ]+) \$ payés en droit de mutation et à (\d+) % des droits qui excèdent ce montant, pour un remboursement additionnel de ([\d ]+) \$/.exec(t);
  if (!m) return null;
  const taux = +m[4] / 100;
  return { exoneration: n(m[3]), taux, plafondTranche: Math.round(n(m[5]) / taux), maximum: n(m[1]), depuis: `${m[2]}-01-01` };
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    quebec: await essai("Québec.ca, droits de mutation", async () => parseQuebec(await texte(u.quebec))),
    montreal: await essai("Ville de Montréal, droits de mutation", async () => parseMontreal(await texte(u.montreal))),
    indexation: await essai("Québec.ca, avis d'indexation", async () => parseIndexation(await texte(u.indexation))),
    credit: await essai("Québec.ca, crédit d'impôt pour l'accès à la propriété", async () => parseCredit(await texte(u.credit))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { quebec: parseQuebec(r("bienvenue-quebec-mutations.txt")), montreal: parseMontreal(r("bienvenue-montreal.txt")), indexation: parseIndexation(r("bienvenue-indexation-2027.txt")), credit: parseCredit(r("bienvenue-credit-premiere.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));

/** La table de l'exercice `annee` : l'exercice précédent est gardé (les calculs de l'année qui finit), l'indexation annoncée pour le suivant aussi. */
export function candidat(sources, precedent, annee, jour) {
  const annees = {};
  for (const [a, v] of Object.entries(precedent.annees)) if (+a >= annee - 1 && +a !== annee) annees[a] = copie(v);
  const q = sources.quebec, m = sources.montreal;
  annees[annee] = { seuils: q.seuils.slice() };
  if (m && m.annee === annee) annees[annee].montreal = copie(m.tranches);
  else if (precedent.annees[annee] && precedent.annees[annee].montreal && precedent.annees[annee].seuils.join() === q.seuils.join()) annees[annee].montreal = copie(precedent.annees[annee].montreal);
  const i = sources.indexation;
  if (i && i.exercice === annee + 1 && !annees[annee + 1]) annees[annee + 1] = { seuils: i.apres.slice(), indexation: Math.round(i.taux * 1e4) / 1e6 };
  const ordre = {};
  Object.keys(annees).sort().forEach((a) => (ordre[a] = annees[a]));
  return { exercice: annee, verifie: jour, annees: ordre, credit: sources.credit ? copie(sources.credit) : copie(precedent.credit), source: precedent.source };
}

export function controler({ sources, candidat: c, precedent: p, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { quebec: q, montreal: m, indexation: i, credit } = sources;
  if (!q) raisons.push("source officielle illisible : Québec.ca, droits de mutation (mise en page changée ?)");
  else if (q.exercice !== annee) raisons.push(`Québec.ca donne les tranches de l'exercice ${q.exercice}, pas ${annee} (pas encore mises à jour ?)`);
  if (!m) raisons.push("source officielle illisible : grille de la Ville de Montréal (mise en page changée ?)");
  if (!q || q.exercice !== annee) return { raisons, avertissements, recoupes, nonRecoupes };
  const [a, b] = q.seuils;
  if (!(a > 0 && b > a)) raisons.push("les seuils de base doivent être croissants");
  const prec = p.annees[annee - 1] || (p.exercice === annee ? null : null);
  if (prec) {
    for (const [k, nv, anc] of [["premier seuil", a, prec.seuils[0]], ["second seuil", b, prec.seuils[1]]]) {
      const r = nv / anc;
      if (r < 1 || r > 1.06) raisons.push(`écart suspect : ${k} ${anc} → ${nv} (indexation de ${arr((r - 1) * 100, 2)} %, attendu 0 à 6 %)`);
    }
  }
  if (m) {
    if (m.annee === annee) {
      if (m.tranches[0][0] === a && m.tranches[1][0] === b) recoupes.push("les deux premiers seuils de Montréal sont ceux de Québec.ca");
      else raisons.push(`écart suspect : seuils de Montréal (${m.tranches[0][0]} / ${m.tranches[1][0]}) ≠ seuils de Québec.ca (${a} / ${b})`);
      const rates = m.tranches.map((x) => x[1]), croissant = rates.every((x, k) => k === 0 || x > rates[k - 1]), plafonds = m.tranches.slice(0, -1).map((x) => x[0]);
      if (!croissant) raisons.push("les taux de la grille de Montréal doivent être croissants");
      if (!plafonds.every((x, k) => k === 0 || x > plafonds[k - 1])) raisons.push("les tranches de la grille de Montréal doivent être croissantes");
      const pm = p.annees[p.exercice] && p.annees[p.exercice].montreal;
      if (pm && pm.length !== m.tranches.length) raisons.push(`nombre de tranches de Montréal ${pm.length} → ${m.tranches.length} : changement de structure à confirmer`);
      if (pm && pm.some((x, k) => m.tranches[k] && x[1] !== m.tranches[k][1])) raisons.push("un taux de Montréal a changé : écart suspect, à confirmer");
    } else avertissements.push(`la grille de Montréal publiée est celle de ${m.annee} : celle de ${annee} n'est pas encore parue (la table n'aura pas de tranches de Montréal pour ${annee} tant qu'elle manque)`);
  }
  if (i) {
    const t = p.annees[i.exercice - 1] || c.annees[i.exercice - 1];
    if (t) {
      if (t.seuils.join() === i.avant.join()) recoupes.push(`l'avis d'indexation de ${i.exercice} part des seuils de la table (${i.avant.join(" / ")})`);
      else raisons.push(`écart suspect : l'avis d'indexation de ${i.exercice} part de ${i.avant.join(" / ")}, la table a ${t.seuils.join(" / ")}`);
    }
    const attendu = i.avant.map((x) => Math.round((x * (1 + i.taux / 100)) / 100) * 100);
    if (attendu.join() === i.apres.join()) recoupes.push(`les seuils de ${i.exercice} (${i.apres.join(" / ")}) = les seuils indexés de ${arr(i.taux, 4)} %`);
    else raisons.push(`écart suspect : les seuils de ${i.exercice} de l'avis (${i.apres.join(" / ")}) ne sont pas ceux de l'indexation de ${i.taux} % (${attendu.join(" / ")})`);
    if (c.annees[i.exercice] && c.annees[i.exercice].seuils.join() !== i.apres.join()) raisons.push(`la table a des seuils de ${i.exercice} (${c.annees[i.exercice].seuils.join(" / ")}) qui ne sont pas ceux de l'avis (${i.apres.join(" / ")})`);
    if (i.exercice === annee) {
      if (q.seuils.join() === i.apres.join()) recoupes.push(`les seuils de Québec.ca = ceux de l'avis d'indexation de ${annee}`);
      else raisons.push(`écart suspect : seuils de Québec.ca (${q.seuils.join(" / ")}) ≠ avis d'indexation (${i.apres.join(" / ")})`);
    }
  } else if (sources.erreurs && sources.erreurs.some((e) => /avis d'indexation/.test(e))) nonRecoupes.push("avis d'indexation : illisible (l'indexation n'est alors protégée que par la fenêtre de plausibilité)");
  else nonRecoupes.push("avis d'indexation du prochain exercice : pas lu (sa page change chaque année)");
  if (!credit) raisons.push("source officielle illisible : annonce du crédit d'impôt pour l'accès à la propriété");
  else {
    const eq = ["exoneration", "taux", "plafondTranche", "maximum", "depuis"].every((k) => credit[k] === p.credit[k]);
    if (eq) recoupes.push("crédit d'impôt pour l'accès à la propriété : l'annonce de Québec.ca = la table");
    else raisons.push(`écart suspect : le crédit d'impôt pour l'accès à la propriété annoncé (${JSON.stringify(credit)}) n'est plus celui de la table (${JSON.stringify(p.credit)})`);
  }
  nonRecoupes.push("conditions d'admissibilité du crédit : Revenu Québec refuse les robots, non lu (le texte de la page l'indique)");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

const tranches = (tr) => `[${tr.map((x) => `[${x[0] === null ? "null" : x[0]}, ${x[1]}]`).join(", ")}]`;
export function ecrire(T) {
  const annees = Object.keys(T.annees)
    .sort()
    .map((a) => {
      const v = T.annees[a];
      return `    ${a}: {\n      seuils: [${v.seuils.join(", ")}],\n${v.montreal ? `      montreal: ${tranches(v.montreal)},\n` : ""}${v.indexation !== undefined ? `      indexation: ${v.indexation},\n` : ""}    },`;
    })
    .join("\n");
  const c = T.credit;
  return `/**
 * Droits de mutation immobilière (« taxe de bienvenue ») pour /taxe-de-bienvenue : mis à jour chaque
 * année par maj/maj.mjs (voir maj/README.md), à partir de pages officielles qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer \`node live/workers/telepitpit/test-tables.mjs\`.
 * Concaténé devant calculs.js (voir workers-telepitpit.tf) : \`BIENVENUE\` est une constante globale du Worker.
 *
 * annees[AAAA] = l'exercice financier municipal (l'année civile). \`seuils\` : les deux montants qui
 * séparent les tranches de base à 0,5 % / 1 % / 1,5 %, indexés chaque 1er janvier (ministère des
 * Affaires municipales). \`montreal\` : la grille de la Ville de Montréal, publiée par la Ville
 * (une année de Montréal peut manquer tant qu'elle n'est pas publiée). \`credit\` : crédit d'impôt
 * remboursable pour l'accès à la propriété (première habitation), rétroactif au 1er janvier 2026.
 */
const BIENVENUE = {
  exercice: ${T.exercice},
  verifie: ${JSON.stringify(T.verifie)},
  annees: {
${annees}
  },
  credit: { exoneration: ${c.exoneration}, taux: ${c.taux}, plafondTranche: ${c.plafondTranche}, maximum: ${c.maximum}, depuis: ${JSON.stringify(c.depuis)} },
  source: ${fmtSources(T.source)},
};
`;
}
