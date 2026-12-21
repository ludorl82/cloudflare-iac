// Mise à jour annuelle de emprunt-tables.js (règles fédérales du prêt hypothécaire : test de résistance, ratios, mise de fonds, primes).
//
// Ce sont des règles fédérales, qui changent rarement : chaque année, on relit les quatre pages officielles et on REFUSE toute mise à jour si
// leur texte ne dit plus la même chose que la table (pas de table inventée : une règle changée est une décision de personne).
//   - BSIF : taux minimal de qualification = le plus élevé de (taux du contrat + 2 points) et 5,25 % (page mise à jour au moins chaque année) ;
//   - SCHL, critères : ABD 39 % et ATD 44 %, prix maximal assurable de 1,5 M$, mise de fonds minimale (5 % de 500 000 $, 10 % du reste) ;
//   - SCHL, primes : les tranches du ratio prêt-valeur ;
//   - ACFC (Canada.ca) : mise de fonds minimale par tranche de prix, y compris 20 % à partir de 1,5 M$.
import { htmlTexte, lire } from "./lib.mjs";

export const nom = "Règles du prêt hypothécaire";
export const fichier = "emprunt-tables.js";
export const principal = "osfi";
export const constante = "EMPRUNT";
export const anneeDe = (T, annee) => annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  osfi: "https://osfi-bsif.gc.ca/Eng/fi-if/in-ai/Pages/mqr-nfo.aspx",
  exigences: "https://www.cmhc-schl.gc.ca/consumers/home-buying/mortgage-loan-insurance-for-consumers/what-are-the-general-requirements-to-qualify-for-homeowner-mortgage-loan-insurance",
  primes: "https://www.cmhc-schl.gc.ca/en/finance-and-investing/mortgage-loan-insurance/mortgage-loan-insurance-homeownership-programs/cmhc-mortgage-loan-insurance-cost",
  acfc: "https://www.canada.ca/en/financial-consumer-agency/services/mortgages/down-payment.html",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const dollars = (s) => Math.round(Number(String(s).replace(/,| million/g, "")) * (/million/.test(s) ? 1e6 : 1));

/** BSIF : { majoration, plancher } (fractions) d'après « Current rate: The greater of the mortgage contract rate plus 2% or 5.25% » et le tampon et le plancher actuels. */
export function parseOsfi(texte) {
  const t = norm(texte);
  const a = /Current rate: The greater of the mortgage contract rate plus (\d+(?:\.\d+)?)% or (\d+(?:\.\d+)?)%/.exec(t);
  const b = /The buffer : Currently set at (\d+(?:\.\d+)?) ?%/.exec(t), c = /The floor : Currently set at (\d+(?:\.\d+)?) ?%/.exec(t);
  if (!a || !b || !c || +a[1] !== +b[1] || +a[2] !== +c[1]) return null;
  return { majoration: Math.round(+a[1] * 10) / 1000, plancher: Math.round(+a[2] * 100) / 10000 };
}

/** SCHL, critères : { abd, atd, plafondAssurable, taux1, tranche, taux2 }. */
export function parseExigences(texte) {
  const t = norm(texte);
  const a = /shouldn't represent more than (\d+)%\* of your gross household income \(Gross Debt Service \(GDS\) ratio\)/.exec(t), b = /Your total debt load shouldn't be more than (\d+)%\* of your gross household income/.exec(t);
  const c = /must be below \$([\d,]+) for homeowner loans/.exec(t), d = /For a purchase price of \$([\d,]+) or less, the minimum down payment is (\d+)%\. When the purchase price is above \$[\d,]+, the minimum down payment is (\d+)% for the first \$([\d,]+) and (\d+)% for the remaining portion/.exec(t);
  if (!a || !b || !c || !d || dollars(d[1]) !== dollars(d[4]) || +d[2] !== +d[3]) return null;
  return { abd: +a[1] / 100, atd: +b[1] / 100, plafondAssurable: dollars(c[1]), taux1: +d[2] / 100, tranche: dollars(d[1]), taux2: +d[5] / 100 };
}

/** SCHL, primes : [[ratio prêt-valeur maximal, prime]] pour les tranches au-dessus de 80 %. */
export function parsePrimes(texte) {
  const t = norm(texte), out = [];
  for (const m of t.matchAll(/(\d+\.\d+)% to (\d+)% (\d+\.\d+)% (\d+\.\d+)%/g)) if (+m[1] > 80) out.push([+m[2] / 100, Math.round(+m[3] * 100) / 10000]);
  return out.length ? out : null;
}

/** ACFC : { taux1, tranche, taux2, plafondAssurable, sansAssurance } d'après le tableau de la mise de fonds minimale. */
export function parseAcfc(texte) {
  const t = norm(texte);
  const m = /\$([\d,]+) or less (\d+)% of the purchase price \$[\d,]+ to \$([\d.]+ million) (\d+)% of the first \$([\d,]+) of the purchase price (\d+)% for the portion of the purchase price above \$([\d,]+) \$([\d.]+ million) or more (\d+)% of the purchase price/.exec(t);
  if (!m || dollars(m[1]) !== dollars(m[5]) || dollars(m[1]) !== dollars(m[7]) || dollars(m[3]) !== dollars(m[8]) || +m[2] !== +m[4]) return null;
  return { taux1: +m[2] / 100, tranche: dollars(m[1]), taux2: +m[6] / 100, plafondAssurable: dollars(m[3]), sansAssurance: +m[9] / 100 };
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    osfi: await essai("BSIF, taux minimal de qualification", async () => parseOsfi(await texte(u.osfi))),
    exigences: await essai("SCHL, critères de l'assurance prêt hypothécaire", async () => parseExigences(await texte(u.exigences))),
    primes: await essai("SCHL, primes", async () => parsePrimes(await texte(u.primes))),
    acfc: await essai("ACFC, mise de fonds minimale", async () => parseAcfc(await texte(u.acfc))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { osfi: parseOsfi(r("emp-osfi.txt")), exigences: parseExigences(r("emp-exigences.txt")), primes: parsePrimes(r("emp-primes.txt")), acfc: parseAcfc(r("emp-fcac.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));
/** La table ne change que si les pages officielles disent autre chose, ce que le contrôle refuse : le candidat est la table actuelle (date vérifiée mise à jour). */
export function candidat(sources, precedent, annee, jour) {
  return { ...copie(precedent), verifie: jour };
}

export function controler({ sources, precedent: p }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { osfi, exigences, primes, acfc } = sources;
  if (!osfi) raisons.push("source officielle illisible : page du taux minimal de qualification du BSIF (mise en page changée ?)");
  if (!exigences) raisons.push("source officielle illisible : critères de l'assurance prêt hypothécaire de la SCHL");
  if (!primes) raisons.push("source officielle illisible : tableau des primes de la SCHL");
  if (!acfc) raisons.push("source officielle illisible : page de la mise de fonds minimale de l'ACFC");
  if (!osfi || !exigences || !primes || !acfc) return { raisons, avertissements, recoupes, nonRecoupes };
  const meme = (nomR, a, b) => (JSON.stringify(a) === JSON.stringify(b) ? recoupes.push(`${nomR} : la page officielle dit la même chose que la table`) : raisons.push(`écart suspect : ${nomR} : la page officielle dit ${JSON.stringify(a)}, la table ${JSON.stringify(b)}`));
  const m = p.miseDeFonds;
  meme("test de résistance (BSIF : tampon et plancher)", osfi, p.resistance);
  meme("ratios d'endettement (SCHL : ABD et ATD)", { abd: exigences.abd, atd: exigences.atd }, p.ratios);
  meme("mise de fonds minimale (SCHL : 5 % puis 10 %)", { taux1: exigences.taux1, tranche: exigences.tranche, taux2: exigences.taux2 }, { taux1: m.taux1, tranche: m.tranche, taux2: m.taux2 });
  meme("prix maximal assurable (SCHL)", exigences.plafondAssurable, m.plafondAssurable);
  meme("mise de fonds minimale par tranche de prix, 20 % à partir du plafond (ACFC)", acfc, { taux1: m.taux1, tranche: m.tranche, taux2: m.taux2, plafondAssurable: m.plafondAssurable, sansAssurance: m.sansAssurance });
  meme("primes d'assurance au-dessus de 80 % (SCHL)", primes, p.primes);
  nonRecoupes.push("amortissement maximal (25 ou 30 ans) : la SCHL ne le dit pas sur ces pages ; la règle de 30 ans pour les premiers acheteurs et les constructions neuves (15 décembre 2024) vient d'une allocution du ministère des Finances, non relue ; l'outil laisse le choix de 5 à 40 ans");
  nonRecoupes.push("limites ABD et ATD pour un prêt non assuré : le BSIF n'en impose pas, ce sont celles de la SCHL qui servent de repère");
  nonRecoupes.push("prime majorée pour un amortissement de 30 ans ou pour une mise de fonds empruntée : non lue ni calculée");
  nonRecoupes.push("taxe de vente provinciale sur la prime (Québec) : la page de la SCHL dit qu'elle ne s'ajoute pas au prêt ; elle n'est pas calculée");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const J = (o) => JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/^\{/, "{ ").replace(/\}$/, " }");
  return `/**
 * Règles du prêt hypothécaire pour /capacite-emprunt : test de résistance fédéral (taux de qualification), ratios d'endettement
 * de la SCHL, mise de fonds minimale et primes de l'assurance prêt hypothécaire. Ce sont des règles fédérales qui changent
 * rarement : maj/maj.mjs (voir maj/README.md) relit chaque année les pages officielles et REFUSE toute mise à jour si leur texte
 * ne dit plus la même chose que la table. Constante globale du Worker : \`EMPRUNT\`.
 * resistance : taux de qualification = le plus élevé de (taux du contrat + majoration) et plancher (fractions). ratios : ABD
 * (amortissement brut de la dette) et ATD (amortissement total de la dette) maximaux, en fractions du revenu brut. miseDeFonds :
 * 5 % de la tranche jusqu'à \`tranche\`, \`taux2\` au-delà, 20 % à partir de \`plafondAssurable\` (prix de la propriété). primes :
 * [LTV maximal, prime sur le prêt] pour une assurance obligatoire (mise de fonds de moins de 20 %).
 */
const EMPRUNT = {
  verifie: ${JSON.stringify(T.verifie)},
  resistance: ${J(T.resistance)},
  ratios: ${J(T.ratios)},
  miseDeFonds: ${J(T.miseDeFonds)},
  primes: ${JSON.stringify(T.primes).replace(/,/g, ", ").replace(/\], \[/g, "], [")},
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
