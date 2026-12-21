// Mise à jour des allocations pour enfants (enfants-tables.js), chaque juillet : nouvelle période de versement.
//
// ACE : la page de l'ARC « combien vous pourriez recevoir » donne tout (montants, seuils, taux de réduction pour un, deux, trois et
// quatre enfants ou plus) ; contrôle croisé : au second seuil, la réduction fixe est celle du premier palier (taux × écart des deux
// seuils), à 1 $ près, pour chaque nombre d'enfants.
// Allocation famille : Retraite Québec (maximum, minimum, supplément monoparental, fournitures scolaires, enfant handicapé, indexation)
// et le guide du CFFP (les mêmes montants, plus les seuils de réduction, que Retraite Québec ne détaille pas) doivent concorder ;
// le maximum par enfant doit être celui de l'an dernier indexé du taux officiel, à 1 $ près.
import { arr, htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "Allocations pour enfants";
export const fichier = "enfants-tables.js";
export const principal = "ace";
export const constante = "ENFANTS";
export const anneeDe = (T) => +/juillet (\d{4})/.exec(T.periode)[1];
// la période de versement commence en juillet : avant juillet, c'est celle de l'année précédente
export const anneeDefaut = (jour) => (+jour.slice(5, 7) >= 7 ? +jour.slice(0, 4) : +jour.slice(0, 4) - 1);

export const urls = () => ({
  ace: "https://www.canada.ca/fr/agence-revenu/services/prestations-enfants-familles/allocation-canadienne-enfants/combien-recevoir.html",
  retraite: "https://www.retraitequebec.gouv.qc.ca/fr/montants-prestations-et-donnees-base",
  cffp: "https://cffp.recherche.usherbrooke.ca/outils-ressources/guide-mesures-fiscales/allocation-famille/",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(String(s).replace(/\$/g, ""));
const pct = (s) => Math.round(n(s) * 10) / 1000;

/** ACE : { periode, anneeBase, moins6, de6a17, seuils, taux1[4], fixe2[4], taux2[4] }. */
export function parseAce(texte) {
  const t = norm(texte);
  const per = /pour la période de versement de (juillet \d{4} à juin \d{4}) et sont basés sur votre RFNR de (\d{4})/.exec(t);
  const max = /de moins de 6 ans : ([\d ]+) \$ par année \([\d ,]+ \$ par mois\) de 6 à 17 ans : ([\d ]+) \$ par année/.exec(t);
  const s1 = /Si votre RFNR est inférieur à ([\d ]+) \$, vous recevrez le montant maximal/.exec(t);
  if (!per || !max || !s1) return null;
  const blocs = [["Vous avez un enfant à charge", "Vous avez deux enfants à charge"], ["Vous avez deux enfants à charge", "Vous avez trois enfants à charge"], ["Vous avez trois enfants à charge", "Vous avez quatre enfants ou plus à charge"], ["Vous avez quatre enfants ou plus à charge", null]];
  const taux1 = [], fixe2 = [], taux2 = [];
  let s2 = null;
  for (const [a, b] of blocs) {
    const i = t.indexOf(a), j = b ? t.indexOf(b, i) : t.length;
    if (i < 0 || j < 0) return null;
    const bloc = t.slice(i, j), r1 = /supérieur à [\d ]+ \$ jusqu'à ([\d ]+) \$ La réduction (?:totale )?de votre versement (?:total )?correspond à ([\d,]+) % de la partie de votre revenu supérieur à ([\d ]+) \$/.exec(bloc), r2 = /Votre RFNR est supérieur à ([\d ]+) \$ La réduction (?:totale )?de votre versement (?:total )?correspond à ([\d ]+) \$ \+ ([\d,]+) % de la partie de votre revenu supérieur à ([\d ]+) \$/.exec(bloc);
    if (!r1 || !r2 || n(r1[3]) !== n(s1[1]) || n(r2[1]) !== n(r2[4])) return null;
    if (s2 === null) s2 = n(r1[1]);
    if (n(r1[1]) !== s2 || n(r2[1]) !== s2) return null;
    taux1.push(pct(r1[2])); fixe2.push(n(r2[2])); taux2.push(pct(r2[3]));
  }
  return { periode: per[1], anneeBase: +per[2], moins6: n(max[1]), de6a17: n(max[2]), seuils: [n(s1[1]), s2], taux1, fixe2, taux2 };
}

/** Retraite Québec : { annee, indexation (%), maximum, monoMaximum, minimum, monoMinimum, scolaire, handicapAnnuel }. */
export function parseRetraite(texte) {
  const m = /Montants annuels de l'Allocation famille maximaux et minimaux – (\d{4}) Taux d'indexation des prestations au 1 ?er janvier \d{4} ([\d,]+) % Allocation maximale Par enfant ([\d ]+) \$ Famille monoparentale \+ ([\d ]+) \$ Allocation minimale Par enfant ([\d ]+) \$ Famille monoparentale \+ ([\d ]+) \$ Montant annuel pour l'achat de fournitures scolaires – \d{4} Supplément pour l'achat de fournitures scolaires ([\d ]+) \$ Montants annuels pour un enfant handicapé – \d{4} Supplément pour enfant handicapé ([\d ]+) \$/.exec(norm(texte));
  return m ? { annee: +m[1], indexation: n(m[2]), maximum: n(m[3]), monoMaximum: n(m[4]), minimum: n(m[5]), monoMinimum: n(m[6]), scolaire: n(m[7]), handicapAnnuel: n(m[8]) } : null;
}

/** CFFP : { periode, maximum, minimum, monoMaximum, monoMinimum, seuilCouple, seuilMono, taux, scolaire, handicapMensuel } pour la période la plus récente. */
export function parseCffp(texte) {
  const t = norm(texte);
  const h = /Juillet \d{4} à juin \d{4} \(année de référence \d{4}\) (Juillet (\d{4}) à juin \d{4}) \(année de référence (\d{4})\)/.exec(t);
  const m = /Par enfant [\d ]+ \$ [\d ]+ \$ ([\d ]+) \$ ([\d ]+) \$ Supplément pour famille monoparentale [\d ]+ \$ [\d ]+ \$ ([\d ]+) \$ ([\d ]+) \$ Seuil de réduction Couple [\d ]+ \$ -- ([\d ]+) \$ -- Famille monoparentale [\d ]+ \$ -- ([\d ]+) \$ -- Taux de réduction [\d,]+ % -- ([\d,]+) % -- Supplément pour l'achat de fournitures scolaires [\d ]+ \$ -- ([\d ]+) \$ -- Montant mensuel du supplément pour enfant handicapé [\d ]+ \$ -- ([\d ]+) \$/.exec(t);
  return h && m ? { periode: h[1].toLowerCase(), anneeBase: +h[3], maximum: n(m[1]), minimum: n(m[2]), monoMaximum: n(m[3]), monoMinimum: n(m[4]), seuilCouple: n(m[5]), seuilMono: n(m[6]), taux: n(m[7]) / 100, scolaire: n(m[8]), handicapMensuel: n(m[9]) } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    ace: await essai("ARC, Allocation canadienne pour enfants", async () => parseAce(await texte(u.ace))),
    retraite: await essai("Retraite Québec, montants de l'Allocation famille", async () => parseRetraite(await texte(u.retraite))),
    cffp: await essai("CFFP, guide de l'Allocation famille", async () => parseCffp(await texte(u.cffp))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { ace: parseAce(r("ace-combien.txt")), retraite: parseRetraite(r("rq-allocation-famille.txt")), cffp: parseCffp(r("af-cffp.txt")), erreurs: [] };
}

export function candidat(sources, precedent, annee, jour) {
  const a = sources.ace, r = sources.retraite || {}, c = sources.cffp || {};
  const af = precedent.af;
  return {
    periode: a.periode, anneeBase: a.anneeBase, verifie: jour,
    ace: { moins6: a.moins6, de6a17: a.de6a17, seuils: a.seuils, taux1: a.taux1, fixe2: a.fixe2, taux2: a.taux2 },
    af: { maximum: r.maximum ?? c.maximum ?? af.maximum, minimum: r.minimum ?? c.minimum ?? af.minimum, monoMaximum: r.monoMaximum ?? af.monoMaximum, monoMinimum: r.monoMinimum ?? af.monoMinimum, seuilCouple: c.seuilCouple ?? af.seuilCouple, seuilMono: c.seuilMono ?? af.seuilMono, taux: c.taux ?? af.taux, scolaire: r.scolaire ?? af.scolaire, handicapMensuel: c.handicapMensuel ?? af.handicapMensuel },
    source: precedent.source,
  };
}

export function controler({ sources, precedent: p, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { ace, retraite, cffp } = sources;
  if (!ace) raisons.push("source officielle illisible : page « combien vous pourriez recevoir » de l'ARC (mise en page changée ?)");
  if (!retraite) raisons.push("source officielle illisible : page des montants de Retraite Québec");
  if (!cffp) raisons.push("source illisible : guide de l'Allocation famille du CFFP");
  if (!ace || !retraite || !cffp) return { raisons, avertissements, recoupes, nonRecoupes };
  if (ace.periode !== `juillet ${annee} à juin ${annee + 1}`) raisons.push(`la page de l'ARC est pour la période « ${ace.periode} », pas « juillet ${annee} à juin ${annee + 1} » (pas encore mise à jour ?)`);
  if (ace.anneeBase !== annee - 1) raisons.push(`la page de l'ARC se fonde sur le revenu de ${ace.anneeBase}, pas ${annee - 1}`);
  if (cffp.periode !== `juillet ${annee} à juin ${annee + 1}`) raisons.push(`le guide du CFFP est pour « ${cffp.periode} », pas « juillet ${annee} à juin ${annee + 1} » (pas encore mis à jour ?)`);
  if (retraite.annee !== annee) raisons.push(`la page de Retraite Québec donne les montants de ${retraite.annee}, pas ${annee} : l'Allocation famille de juillet ${annee} n'y est pas encore`);
  if (raisons.length) return { raisons, avertissements, recoupes, nonRecoupes };
  // ---- ACE ----
  const a = p.ace, mesmeAnnee = p.periode === ace.periode;
  if (ace.taux1.some((x, i) => !(x > (ace.taux1[i - 1] || 0))) || ace.taux2.some((x, i) => !(x > (ace.taux2[i - 1] || 0)))) raisons.push("les taux de réduction de l'ACE doivent croître avec le nombre d'enfants");
  ace.fixe2.forEach((f, i) => { const att = ace.taux1[i] * (ace.seuils[1] - ace.seuils[0]); if (Math.abs(att - f) > 1) raisons.push(`écart suspect : ACE, ${i + 1} enfant(s) : réduction fixe de ${f} $ au second seuil ≠ ${arr(ace.taux1[i] * 100, 1)} % × (${ace.seuils[1]} − ${ace.seuils[0]}) = ${arr(att, 1)} $`); });
  if (!raisons.some((r) => /réduction fixe/.test(r))) recoupes.push("ACE : au second seuil, la réduction fixe est celle du premier palier (taux × écart des deux seuils), à 1 $ près, pour 1, 2, 3 et 4 enfants ou plus");
  if (!(ace.moins6 > ace.de6a17 && ace.de6a17 > 5000)) raisons.push("ACE : le montant des moins de 6 ans doit dépasser celui des 6 à 17 ans, et être plausible");
  if (JSON.stringify([ace.taux1, ace.taux2]) !== JSON.stringify([a.taux1, a.taux2])) raisons.push("écart suspect : un taux de réduction de l'ACE a changé (réforme ? à confirmer)");
  if (!mesmeAnnee) for (const [k, nv, anc] of [["montant moins de 6 ans", ace.moins6, a.moins6], ["montant 6 à 17 ans", ace.de6a17, a.de6a17], ["premier seuil", ace.seuils[0], a.seuils[0]], ["second seuil", ace.seuils[1], a.seuils[1]]]) { const r = nv / anc; if (r < 1 || r > 1.06) raisons.push(`écart suspect : ACE, ${k} ${anc} → ${nv} $ (indexation de ${arr((r - 1) * 100, 2)} %, attendu 0 à 6 %)`); }
  else if (JSON.stringify([ace.moins6, ace.de6a17, ace.seuils, ace.taux1, ace.fixe2, ace.taux2]) === JSON.stringify([a.moins6, a.de6a17, a.seuils, a.taux1, a.fixe2, a.taux2])) recoupes.push(`ACE de la période « ${ace.periode} » : la page de l'ARC est la table actuelle`);
  else raisons.push("écart suspect : la page de l'ARC pour la même période n'est pas la table actuelle");
  // ---- Allocation famille ----
  const champs = ["maximum", "minimum", "monoMaximum", "monoMinimum", "scolaire"], cf = { maximum: cffp.maximum, minimum: cffp.minimum, monoMaximum: cffp.monoMaximum, monoMinimum: cffp.monoMinimum, scolaire: cffp.scolaire }, rq = { maximum: retraite.maximum, minimum: retraite.minimum, monoMaximum: retraite.monoMaximum, monoMinimum: retraite.monoMinimum, scolaire: retraite.scolaire };
  for (const k of champs) if (cf[k] !== rq[k]) raisons.push(`écart suspect : Allocation famille « ${k} » ${rq[k]} $ (Retraite Québec) ≠ ${cf[k]} $ (CFFP)`);
  if (retraite.handicapAnnuel !== cffp.handicapMensuel * 12) raisons.push(`écart suspect : supplément pour enfant handicapé ${retraite.handicapAnnuel} $ par année (Retraite Québec) ≠ ${cffp.handicapMensuel} $ × 12 (CFFP)`);
  if (!raisons.some((r) => /Allocation famille «|handicapé/.test(r))) recoupes.push("Allocation famille : Retraite Québec et le guide du CFFP donnent les mêmes montants (maximum, minimum, supplément monoparental, fournitures scolaires, enfant handicapé)");
  if (cffp.taux !== p.af.taux) raisons.push(`écart suspect : taux de réduction de l'Allocation famille ${p.af.taux * 100} % → ${cffp.taux * 100} % (réforme ? à confirmer)`);
  if (!(retraite.maximum > retraite.minimum && retraite.monoMaximum > retraite.monoMinimum && cffp.seuilCouple > cffp.seuilMono)) raisons.push("Allocation famille : maximum > minimum et seuil du couple > seuil monoparental attendus");
  if (retraite.annee > annee - 1 && p.periode !== ace.periode) {
    const f = 1 + retraite.indexation / 100;
    if (retraite.indexation < 0 || retraite.indexation > 6) raisons.push(`taux d'indexation officiel de ${retraite.indexation} % hors de la fenêtre 0 à 6 %`);
    for (const k of ["maximum", "minimum", "monoMaximum", "monoMinimum"]) if (Math.abs(retraite[k] - p.af[k] * f) > 1.01) raisons.push(`écart suspect : Allocation famille « ${k} » ${p.af[k]} → ${retraite[k]} $ ; indexé de ${retraite.indexation} % on attend ${arr(p.af[k] * f, 1)} $ à 1 $ près`);
    const rs = [cffp.seuilCouple / p.af.seuilCouple, cffp.seuilMono / p.af.seuilMono];
    for (const r of rs) if (r < 1 || r > 1.06) raisons.push(`écart suspect : seuil de réduction de l'Allocation famille indexé de ${arr((r - 1) * 100, 2)} % (attendu 0 à 6 %)`);
    if (Math.abs(rs[0] - rs[1]) > 0.002) raisons.push("écart suspect : les deux seuils de réduction (couple et monoparentale) ne sont pas indexés du même taux");
    if (!raisons.some((r) => /indexé|indexation/.test(r))) recoupes.push(`maximum, minimum et suppléments = ceux de l'an dernier indexés de ${retraite.indexation} % (Retraite Québec), à 1 $ près ; seuils de réduction indexés du même taux (couple et monoparentale)`);
  } else if (p.periode === ace.periode) { const meme = ["maximum", "minimum", "monoMaximum", "monoMinimum", "scolaire", "seuilCouple", "seuilMono", "taux"].every((k) => (cffp[k] ?? retraite[k]) === p.af[k]); if (meme) recoupes.push("Allocation famille de la période en cours : les montants publiés sont la table actuelle"); else raisons.push("écart suspect : les montants publiés de l'Allocation famille pour la même période ne sont pas la table actuelle"); }
  nonRecoupes.push("seuils de réduction de l'Allocation famille : une seule source lisible (le guide du CFFP) ; Retraite Québec ne les donne pas sur sa page des montants (recoupés avec les montants et l'indexation seulement)");
  nonRecoupes.push("garde partagée, prestation fédérale pour enfants handicapés, soutien aux enfants handicapés nécessitant des soins exceptionnels : non lus (non calculés par l'outil)");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

const tab = (a) => `[${a.join(", ")}]`;
export function ecrire(T) {
  const a = T.ace, f = T.af;
  return `/**
 * Allocations pour enfants pour /allocations-enfants : Allocation canadienne pour enfants (ACE, ARC) et
 * Allocation famille (Retraite Québec). Mises à jour par maj/maj.mjs (voir maj/README.md) quand une nouvelle
 * période de versement commence (en juillet) ; on peut aussi les éditer à la main (même format), puis lancer
 * \`node live/workers/telepitpit/test-tables-quebec.mjs\`. Constante globale du Worker : \`ENFANTS\`.
 * \`periode\` : de juillet à juin, selon le revenu de l'année \`anneeBase\`.
 * ACE : \`seuils\` = [début de la réduction, début de la seconde réduction] ; \`taux1[k]\` = taux de la première réduction pour
 * k+1 enfant(s) (4 = quatre ou plus) ; \`fixe2[k]\` + \`taux2[k]\` = réduction totale au-delà du second seuil.
 * Allocation famille : réduction de \`taux\` au-delà du seuil (couple ou famille monoparentale) sur le total des enfants,
 * sans descendre sous le minimum.
 */
const ENFANTS = {
  periode: ${JSON.stringify(T.periode)},
  anneeBase: ${T.anneeBase},
  verifie: ${JSON.stringify(T.verifie)},
  ace: { moins6: ${a.moins6}, de6a17: ${a.de6a17}, seuils: ${tab(a.seuils)}, taux1: ${tab(a.taux1)}, fixe2: ${tab(a.fixe2)}, taux2: ${tab(a.taux2)} },
  af: { maximum: ${f.maximum}, minimum: ${f.minimum}, monoMaximum: ${f.monoMaximum}, monoMinimum: ${f.monoMinimum}, seuilCouple: ${f.seuilCouple}, seuilMono: ${f.seuilMono}, taux: ${f.taux}, scolaire: ${f.scolaire}, handicapMensuel: ${f.handicapMensuel} },
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
