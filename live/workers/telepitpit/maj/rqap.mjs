// Mise à jour annuelle de rqap-tables.js (RQAP : cotisations, revenu maximal assurable, semaines et pourcentages), chaque janvier.
//
// Trois pages de Québec.ca (ministère du Travail et Retraite Québec) et une table du site :
//   - le tableau des taux de cotisation (salarié, employeur, travailleur autonome) et des cotisations maximales ;
//   - la page du revenu maximal assurable ;
//   - la page du choix du régime (semaines et pourcentages de chaque prestation).
// Contrôle croisé fort : chaque cotisation maximale publiée doit être le taux × le revenu maximal assurable, au sou près ; et le
// taux et le maximum doivent être ceux de la table d'impôt (IMPOTS.cotisations.rqap), qui vient d'une autre source.
import { arr, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "RQAP";
export const fichier = "rqap-tables.js";
export const principal = "taux";
export const constante = "RQAP";
export const anneeDe = (T) => T.annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

const B = "https://www.quebec.ca";
export const urls = () => ({
  taux: `${B}/entreprises-et-travailleurs-autonomes/administrer-gerer/embauche-gestion-personnel/assurance-parentale/taux-cotisations`,
  maximum: `${B}/entreprises-et-travailleurs-autonomes/administrer-gerer/embauche-gestion-personnel/assurance-parentale/revenu-maximal-assurable`,
  regimes: `${B}/famille-et-soutien-aux-personnes/grossesse-parentalite/aide-financiere-prestations/regime-quebecois-assurance-parentale/grossesse-naissance/choix-regime`,
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(String(s).replace(/\$/g, ""));
const pct = (s) => Math.round(n(s) * 1000) / 100000;

/** { annees: [A, B], salarie: [a, b], salarieMax: [a, b], employeur…, autonome… } (taux en fractions, maximums en $). */
export function parseTaux(texte) {
  const t = norm(texte);
  const h = /Type de cotisants (\d{4}) (\d{4})/.exec(t);
  const ligne = (cle) => new RegExp(`${cle} Taux de cotisation : ([\\d,]+) % Cotisations maximales : ([\\d ,]+) \\$ Taux de cotisation : ([\\d,]+) % Cotisations maximales : ([\\d ,]+) \\$`).exec(t);
  const s = ligne("Salariés"), e = ligne("Employeurs"), a = ligne("Travailleurs autonomes");
  if (!h || !s || !e || !a) return null;
  const x = (m) => ({ taux: [pct(m[1]), pct(m[3])], max: [n(m[2]), n(m[4])] });
  return { annees: [+h[1], +h[2]], salarie: x(s), employeur: x(e), autonome: x(a) };
}

/** { [annee]: revenu maximal assurable } d'après « … à 98 000 $ pour 2025 et à 103 000 $ pour 2026 ». */
export function parseMaximum(texte) {
  const m = /s'établit à ([\d ]+) \$ pour (\d{4}) et à ([\d ]+) \$ pour (\d{4})/.exec(norm(texte));
  return m ? { [m[2]]: n(m[1]), [m[4]]: n(m[3]) } : null;
}

/** Tableau récapitulatif : les deux régimes. */
export function parseRegimes(texte) {
  const t = norm(texte);
  const m = /Maternité ou exclusives à la personne pour grossesse ou accouchement (\d+) semaines à (\d+) % du revenu (\d+) semaines à (\d+) % du revenu Paternité ou exclusives au parent qui n'a pas donné naissance à l'enfant (\d+) semaines à (\d+) % du revenu (\d+) semaines à (\d+) % du revenu .*? Parentales exclusives pour parent seul (\d+) semaines à (\d+) % du revenu (\d+) semaines à (\d+) % du revenu Parentales partageables entre les parents (\d+) semaines (\d+) premières semaines à (\d+) % du revenu (\d+) semaines suivantes à (\d+) % du revenu (\d+) semaines de prestations additionnelles à (\d+) % du revenu dès que (\d+) semaines de prestations parentales partageables ont été versées à chaque parent\. (\d+) semaines à (\d+) % du revenu (\d+) semaines de prestations additionnelles à (\d+) % du revenu dès que (\d+) semaines/.exec(t);
  if (!m) return null;
  const v = m.slice(1).map(Number), p = (x) => x / 100;
  if (v[12] !== v[13] + v[15]) return null; // 32 = 7 + 25
  return {
    base: { maternite: [v[0], p(v[1])], paternite: [v[4], p(v[5])], unique: [v[8], p(v[9])], parentalesA: [v[13], p(v[14])], parentalesB: [v[15], p(v[16])], additionnelles: [v[17], p(v[18])], seuilAdditionnel: v[19] },
    particulier: { maternite: [v[2], p(v[3])], paternite: [v[6], p(v[7])], unique: [v[10], p(v[11])], parentalesA: [v[20], p(v[21])], parentalesB: [0, p(v[21])], additionnelles: [v[22], p(v[23])], seuilAdditionnel: v[24] },
  };
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    taux: await essai("Québec.ca, taux de cotisation au RQAP", async () => parseTaux(await texte(u.taux))),
    maximum: await essai("Québec.ca, revenu maximal assurable", async () => parseMaximum(await texte(u.maximum))),
    regimes: await essai("Québec.ca, choix du régime du RQAP", async () => parseRegimes(await texte(u.regimes))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { taux: parseTaux(r("rqap-taux.txt")), maximum: parseMaximum(r("rqap-maximum.txt")), regimes: parseRegimes(r("rqap-recapitulatif.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));
export function candidat(sources, precedent, annee, jour) {
  const t = sources.taux, i = t.annees.indexOf(annee), nomR = (k) => precedent.regimes[k].nom;
  const regimes = {};
  for (const k of ["base", "particulier"]) regimes[k] = { nom: nomR(k), ...copie(sources.regimes ? sources.regimes[k] : precedent.regimes[k]) };
  return { annee, verifie: jour, maximum: sources.maximum && sources.maximum[annee] ? sources.maximum[annee] : precedent.maximum, cotisation: i < 0 ? copie(precedent.cotisation) : { salarie: t.salarie.taux[i], employeur: t.employeur.taux[i], autonome: t.autonome.taux[i] }, regimes, source: precedent.source };
}

export function controler({ sources, candidat: c, precedent: p, annee, contexte = {} }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { taux, maximum, regimes } = sources;
  if (!taux) raisons.push("source officielle illisible : taux de cotisation au RQAP de Québec.ca (mise en page changée ?)");
  if (!maximum) raisons.push("source officielle illisible : revenu maximal assurable de Québec.ca");
  if (!regimes) raisons.push("source officielle illisible : tableau des régimes du RQAP de Québec.ca");
  if (!taux || !maximum || !regimes) return { raisons, avertissements, recoupes, nonRecoupes };
  const i = taux.annees.indexOf(annee);
  if (i < 0) { raisons.push(`la page des taux du RQAP donne ${taux.annees.join(" et ")}, pas ${annee} (pas encore mise à jour ?)`); return { raisons, avertissements, recoupes, nonRecoupes }; }
  if (!maximum[annee]) raisons.push(`la page du revenu maximal assurable ne donne pas ${annee}`);
  const mie = maximum[annee];
  for (const k of ["salarie", "employeur", "autonome"]) {
    const attendu = Math.round(taux[k].taux[i] * mie * 100) / 100;
    if (mie && Math.abs(attendu - taux[k].max[i]) > 0.011) raisons.push(`écart suspect : cotisation maximale ${k} ${taux[k].max[i]} $ ≠ taux ${arr(taux[k].taux[i] * 100, 3)} % × ${mie} $ = ${attendu} $`);
  }
  if (!raisons.some((r) => /cotisation maximale/.test(r))) recoupes.push("les trois cotisations maximales publiées = taux × revenu maximal assurable, au sou près (deux pages différentes)");
  if (taux.annees[0] === annee - 1 || taux.annees.includes(annee - 1)) { const j = taux.annees.indexOf(annee - 1); if (j >= 0 && p.annee === annee - 1) { if (taux.salarie.taux[j] === p.cotisation.salarie && taux.employeur.taux[j] === p.cotisation.employeur && taux.autonome.taux[j] === p.cotisation.autonome && maximum[annee - 1] === p.maximum) recoupes.push(`la colonne de ${annee - 1} (taux et maximum) est la table actuelle`); else raisons.push(`écart suspect : la colonne de ${annee - 1} de Québec.ca n'est pas la table actuelle`); } }
  if (mie && p.annee < annee) { const r = mie / p.maximum; if (r < 1 || r > 1.08) raisons.push(`écart suspect : revenu maximal assurable ${p.maximum} → ${mie} $ (${arr((r - 1) * 100, 1)} %, attendu 0 à 8 %)`); }
  for (const k of ["salarie", "employeur", "autonome"]) { const r = taux[k].taux[i] / (p.annee === annee ? p.cotisation[k] : taux[k].taux[taux.annees.indexOf(annee - 1)] || p.cotisation[k]); if (r < 0.7 || r > 1.3) raisons.push(`écart suspect : taux ${k} de ${annee} (${arr(taux[k].taux[i] * 100, 3)} %) hors de ±30 % de l'an dernier`); }
  const I = contexte.IMPOTS;
  if (I && I.cotisations && I.cotisations.rqap) {
    if (I.annee === annee) { if (I.cotisations.rqap.taux === taux.salarie.taux[i] && I.cotisations.rqap.max === mie) recoupes.push("taux et maximum du salarié = ceux de la table d'impôt (RQAP), qui vient d'une autre source"); else raisons.push(`écart suspect : la table d'impôt a un RQAP de ${I.cotisations.rqap.taux} sur ${I.cotisations.rqap.max} $, Québec.ca ${taux.salarie.taux[i]} sur ${mie} $`); }
    else nonRecoupes.push(`table d'impôt de ${I.annee} (pas ${annee}) : elle n'a pas encore été mise à jour, pas de recoupement avec son RQAP`);
  }
  const rp = p.regimes;
  for (const k of ["base", "particulier"]) for (const cle of ["maternite", "paternite", "unique", "parentalesA", "parentalesB", "additionnelles"]) if (JSON.stringify(regimes[k][cle]) !== JSON.stringify(rp[k][cle])) raisons.push(`écart suspect : prestations « ${cle} » du régime ${k} ${JSON.stringify(rp[k][cle])} → ${JSON.stringify(regimes[k][cle])} (réforme ? à confirmer)`);
  if (!raisons.some((r) => /prestations «/.test(r))) recoupes.push("semaines et pourcentages des deux régimes inchangés");
  nonRecoupes.push("majoration pour faible revenu, naissances multiples, adoption : non lus (non calculés par l'outil)");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

const reg = (r) => `{ nom: ${JSON.stringify(r.nom)}, maternite: [${r.maternite}], paternite: [${r.paternite}], parentalesA: [${r.parentalesA}], parentalesB: [${r.parentalesB}], additionnelles: [${r.additionnelles}], seuilAdditionnel: ${r.seuilAdditionnel}, unique: [${r.unique}] }`;
export function ecrire(T) {
  const c = T.cotisation;
  return `/**
 * Régime québécois d'assurance parentale (RQAP) pour /rqap : cotisations, revenu maximal assurable, semaines et
 * pourcentages des deux régimes. Mis à jour chaque janvier par maj/maj.mjs (voir maj/README.md) ; on peut aussi
 * l'éditer à la main (même format), puis lancer \`node live/workers/telepitpit/test-tables-quebec.mjs\`.
 * Constante globale du Worker : \`RQAP\`. Chaque prestation (maternite, paternite, parentalesA, parentalesB, additionnelles,
 * unique) : [nombre de semaines, pourcentage du revenu hebdomadaire moyen].
 */
const RQAP = {
  annee: ${T.annee},
  verifie: ${JSON.stringify(T.verifie)},
  maximum: ${T.maximum},
  cotisation: { salarie: ${c.salarie}, employeur: ${c.employeur}, autonome: ${c.autonome} },
  regimes: {
    base: ${reg(T.regimes.base)},
    particulier: ${reg(T.regimes.particulier)},
  },
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
