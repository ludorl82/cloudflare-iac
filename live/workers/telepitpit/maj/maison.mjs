// Mise à jour annuelle de maison-neuve-tables.js (remboursements de TPS et de TVQ pour une habitation neuve).
//
// Ces règles sont des lois et changent rarement : chaque année, on relit les pages officielles et on REFUSE toute mise à jour si leur
// texte ne dit plus la même chose que la table (pas de table inventée : une règle changée est une décision de personne).
//   - ARC, remboursement pour les acheteurs d'une première habitation : tout jusqu'à 50 000 $, plein jusqu'à 1 million, nul à 1,5 million ;
//   - ARC, remboursement pour habitations neuves : nul à partir de 450 000 $ (les 36 %, 6 300 $ et 350 000 $ sont dans le guide RC4028,
//     un PDF non lu : dit dans « non recoupés ») ;
//   - Finances Québec : TVQ 50 % jusqu'à 200 000 $, dégressive jusqu'à 300 000 $, maximum d'environ 9 975 $ (= 50 % de la TVQ de 200 000 $).
import { htmlTexte, lire, nombreFr } from "./lib.mjs";

export const nom = "Remboursements de TPS et de TVQ (maison neuve)";
export const fichier = "maison-neuve-tables.js";
export const principal = "premiere";
export const constante = "MAISON";
export const anneeDe = (T, annee) => annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  premiere: "https://www.canada.ca/fr/agence-revenu/services/impot/entreprises/sujets/tps-tvh-entreprises/remboursements-tps-tvh/remboursement-tps-tvh-acheteurs-premiere-habitations/quel-remboursement.html",
  habitationsNeuves: "https://www.canada.ca/fr/agence-revenu/services/impot/entreprises/sujets/tps-tvh-entreprises/remboursements-tps-tvh/remboursement-habitations-neuves.html",
  tvq: "https://www.budget.finances.gouv.qc.ca/Budget/outils/depenses-fiscales/fiches/fiche-310303.asp",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ");
const n = (s) => nombreFr(String(s).replace(/\$/g, ""));
const million = (s) => Math.round(nombreFr(s) * 1e6);

/** ARC, première habitation : { maximum, pleinJusqua, nulA, exemple: [valeur, remboursement] }. */
export function parsePremiere(texte) {
  const t = norm(texte);
  const m = /jusqu'à ([\d ]+) \$ \. Pour les habitations neuves : valant jusqu'à (\d+(?:,\d+)?) million de dollars, le remboursement peut atteindre 100 % \(jusqu'à un maximum de ([\d ]+) \$ \) valant entre (\d+(?:,\d+)?) million et (\d+(?:,\d+)?) million de dollars, le remboursement maximal diminue graduellement valant (\d+(?:,\d+)?) million de dollars ou plus, il n'y a pas de remboursement Exemple de remboursement réduit Une personne admissible achète une habitation neuve pour (\d+(?:,\d+)?) million de dollars\..*?donne droit à (\d+) % du remboursement maximal de ([\d ]+) \$ \. L'acheteur a donc droit à un remboursement de ([\d ]+) \$/.exec(t);
  if (!m || n(m[1]) !== n(m[3]) || million(m[2]) !== million(m[4]) || million(m[5]) !== million(m[6])) return null;
  return { maximum: n(m[1]), pleinJusqua: million(m[2]), nulA: million(m[5]), exemple: [million(m[7]), n(m[10])], exemplePourcentage: +m[8] };
}

/** ARC, habitations neuves : { nulA } d'après « … est inférieure à 450 000 $ ». */
export function parseHabitationsNeuves(texte) {
  const m = /juste valeur marchande de la maison lorsque la construction est achevée en grande partie est inférieure à ([\d ]+) \$/.exec(norm(texte));
  return m ? { nulA: n(m[1]) } : null;
}

/** Finances Québec, TVQ : { tauxRemboursement, pleinJusqua, nulA, maximum }. */
export function parseTvq(texte) {
  const m = /habitations de ([\d ]+) \$ ou moins, le remboursement est de (\d+) % de la TVQ totale payée\. Le remboursement diminue progressivement pour les habitations dont le prix est situé entre ([\d ]+) \$ et ([\d ]+) \$\. Le remboursement maximum est de l'ordre de ([\d ]+) \$/.exec(norm(texte));
  return m && n(m[1]) === n(m[3]) ? { pleinJusqua: n(m[1]), tauxRemboursement: +m[2] / 100, nulA: n(m[4]), maximum: n(m[5]) } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    premiere: await essai("ARC, remboursement pour les acheteurs d'une première habitation", async () => parsePremiere(await texte(u.premiere))),
    habitationsNeuves: await essai("ARC, remboursement pour habitations neuves", async () => parseHabitationsNeuves(await texte(u.habitationsNeuves))),
    tvq: await essai("Finances Québec, remboursement de la TVQ pour habitation neuve", async () => parseTvq(await texte(u.tvq))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { premiere: parsePremiere(r("maison-tps-premiere.txt")), habitationsNeuves: parseHabitationsNeuves(r("maison-tps-habitations-neuves.txt")), tvq: parseTvq(r("maison-qst.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));
/** La table ne change que si les pages officielles disent autre chose, ce que le contrôle refuse : le candidat est la table actuelle (date vérifiée mise à jour). */
export function candidat(sources, precedent, annee, jour) {
  return { ...copie(precedent), verifie: jour };
}

export function controler({ sources, precedent: p }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { premiere, habitationsNeuves, tvq } = sources;
  if (!premiere) raisons.push("source officielle illisible : page du remboursement pour une première habitation de l'ARC (mise en page changée ?)");
  if (!habitationsNeuves) raisons.push("source officielle illisible : page du remboursement pour habitations neuves de l'ARC");
  if (!tvq) raisons.push("source officielle illisible : fiche du remboursement de la TVQ de Finances Québec");
  if (!premiere || !habitationsNeuves || !tvq) return { raisons, avertissements, recoupes, nonRecoupes };
  const t = p.tps, q = p.tvq;
  const meme = (nomR, a, b) => (JSON.stringify(a) === JSON.stringify(b) ? recoupes.push(`${nomR} : la page officielle dit la même chose que la table`) : raisons.push(`écart suspect : ${nomR} : la page officielle dit ${JSON.stringify(a)}, la table ${JSON.stringify(b)} (une règle a changé : à décider)`));
  meme("TPS, première habitation", { maximum: premiere.maximum, pleinJusqua: premiere.pleinJusqua, nulA: premiere.nulA }, t.premiere);
  meme("TPS, habitations neuves (valeur nulle à partir de)", habitationsNeuves.nulA, t.rhn.nulA);
  meme("TVQ", { tauxRemboursement: tvq.tauxRemboursement, pleinJusqua: tvq.pleinJusqua, nulA: tvq.nulA, maximum: tvq.maximum }, { tauxRemboursement: q.tauxRemboursement, pleinJusqua: q.pleinJusqua, nulA: q.nulA, maximum: q.maximum });
  // l'exemple de l'ARC (1,25 M$ → 25 000 $) doit se retrouver avec la formule de la table
  const [v, r] = premiere.exemple, calc = Math.round((t.premiere.maximum * (t.premiere.nulA - v)) / (t.premiere.nulA - t.premiere.pleinJusqua));
  if (calc === r) recoupes.push(`l'exemple de l'ARC (${v} $ → ${r} $) se retrouve avec la décroissance en ligne droite de la table`); else raisons.push(`écart suspect : l'exemple de l'ARC (${v} $ → ${r} $) ne se retrouve pas avec la formule de la table (${calc} $)`);
  // cohérences internes des taux légaux
  if (Math.abs(t.premiere.maximum - t.taux * t.premiere.pleinJusqua) < 1) recoupes.push("TPS première habitation : maximum = 5 % de 1 million");
  else raisons.push("le maximum du remboursement première habitation n'est plus 5 % de la valeur pleine");
  if (Math.abs(q.maximum - q.tauxRemboursement * q.taux * q.pleinJusqua) < 1) recoupes.push("TVQ : maximum = 50 % de la TVQ sur 200 000 $");
  else raisons.push("le maximum du remboursement de la TVQ n'est plus 50 % de la TVQ sur la valeur pleine");
  nonRecoupes.push("remboursement pour habitations neuves (36 %, 6 300 $, valeur pleine jusqu'à 350 000 $) : le guide RC4028 est un PDF non lu ; seul le seuil de 450 000 $ est recoupé");
  nonRecoupes.push("TVQ : Revenu Québec, qui publie les conditions, refuse les robots ; seule la fiche de Finances Québec est lue");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

const L = (o) => JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/^\{/, "{ ").replace(/\}$/, " }");
export function ecrire(T) {
  return `/**
 * Remboursements de TPS et de TVQ sur une habitation neuve pour /remboursement-maison-neuve. Ce sont des règles de
 * loi, qui changent rarement : maj/maj.mjs (voir maj/README.md) relit chaque année les pages officielles et refuse
 * toute mise à jour si leur texte ne dit plus la même chose. Constante globale du Worker : \`MAISON\`.
 * tps : taux de la TPS ; remboursement pour habitations neuves (RHN) : \`taux\` de la TPS, \`maximum\`, plein jusqu'à
 * \`pleinJusqua\`, nul à \`nulA\` (juste valeur marchande) ; première habitation : toute la TPS jusqu'à \`maximum\`,
 * plein jusqu'à \`pleinJusqua\`, nul à \`nulA\`. tvq : taux de la TVQ ; remboursement partiel de \`tauxRemboursement\` de la
 * TVQ jusqu'à \`maximum\`, plein jusqu'à \`pleinJusqua\`, nul à \`nulA\`.
 */
const MAISON = {
  verifie: ${JSON.stringify(T.verifie)},
  tps: {
    taux: ${T.tps.taux},
    rhn: ${L(T.tps.rhn)},
    premiere: ${L(T.tps.premiere)},
  },
  tvq: ${L(T.tvq)},
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
