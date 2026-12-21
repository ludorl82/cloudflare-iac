// Mise à jour annuelle de bail-tables.js (délais d'un bail de logement au Québec : avis de modification, réponse du locataire, demande au TAL).
//
// Ce sont des règles du Code civil du Québec (art. 1942, 1945 et 1947) : chaque année, on relit les documents du Tribunal administratif du logement
// et on REFUSE toute mise à jour si leur texte ne dit plus la même chose que la table (pas de table inventée : une règle changée est une décision de
// personne).
//   - TAL, avis TAL-819 (PDF) : le tableau « avis du locateur / réponse du locataire / demande au Tribunal » par type de bail, chambre comprise ;
//   - TAL, questions et réponses (PDF) : le délai d'un mois du locataire et l'exemple du 15 janvier au 15 février ;
//   - Éducaloi : les mêmes délais, les exemples de dates (bail finissant le 30 juin : du 1er janvier au 31 mars) et l'avis du locataire qui quitte.
// Le texte du Code civil (LégisQuébec) refuse les robots : il n'est pas lu (dit dans « non recoupés »). Des dates seulement, jamais de conseil juridique.
import { htmlTexte, lire, pdfTexte } from "./lib.mjs";

export const nom = "Délais d'un bail";
export const fichier = "bail-tables.js";
export const principal = "tal819";
export const constante = "BAIL";
export const anneeDe = (T, annee) => annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  tal819: "https://www.tal.gouv.qc.ca/sites/default/files/notices/TAL_819_E.pdf",
  talQr: "https://www.tal.gouv.qc.ca/sites/default/files/Laugmentation%20de%20loyer.pdf",
  educaloi: "https://educaloi.qc.ca/capsules/le-renouvellement-de-bail-et-la-hausse-de-loyer",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ").replace(/ ([,.;:])/g, "$1");

/** TAL-819 : { long: [min, max], court, indetermine, chambre: [jours], reponseMois, tribunalMois } d'après le tableau des délais. */
export function parseTal819(texte) {
  const t = norm(texte);
  const m = /Bail de 12 mois ou plus Entre (\d+) et (\d+) mois avant la fin du bail (\d+) mois de la réception de l'avis de modification\..*?(\d+) mois de la réception du refus du locataire\..*?Bail de moins de 12 mois Entre (\d+) et (\d+) mois avant la fin du bail Bail à durée indéterminée Entre (\d+) et (\d+) mois avant la modification proposée Bail d'une chambre Entre (\d+) et (\d+) jours avant la fin du bail à durée fixe ou avant la modification proposée/.exec(t);
  if (!m || !/art\. 1942, 1945 et 1947 C\.c\.Q\./.test(t)) return null;
  return { long: [+m[1], +m[2]], court: [+m[5], +m[6]], indetermine: [+m[7], +m[8]], chambre: [+m[9], +m[10]], reponseMois: +m[3], tribunalMois: +m[4] };
}

/** TAL, questions et réponses : { reponseMois, exemple: true } (1 mois ; « le 15 janvier, jusqu'au 15 février »). */
export function parseQr(texte) {
  const t = norm(texte);
  const a = /Soit (\d+) mois à compter de la réception de l'avis/.exec(t), b = /Si je reçois l'avis le 15 janvier, j'ai jusqu'au 15 février suivant pour y répondre/.test(t);
  return a && b ? { reponseMois: +a[1], exemple: true } : null;
}

/** Éducaloi : { long, court, indetermine (mois), exemples: [[type, fin, tôt, tard]], locataire: { indetermine, long } }. */
export function parseEducaloi(texte) {
  const t = norm(texte);
  const a = /12 mois et plus (\d+) à (\d+) mois avant la fin du bail Si le bail se termine le 30 juin 2025, \S+ doit envoyer son avis entre le 1 ?er janvier et le 31 mars 2025\. Moins de 12 mois (\d+) à (\d+) mois avant la fin du bail Si le bail se termine le 30 novembre 2025, \S+ doit envoyer l'avis à ses locataires entre le 30 septembre 2025 et le 31 octobre 2025\. Durée indéterminée (\d+) à (\d+) mois avant la modification demandée Si la modification est prévue pour le 30 mai 2025, \S+ doit envoyer l'avis à ses locataires entre le 30 mars 2025 et le 30 avril 2025\./.exec(t);
  const b = /le locataire doit donner un avis écrit d'un à deux mois avant de quitter les lieux\. S'il s'agit d'un bail de 12 mois ou plus, le locataire doit donner son avis entre (\d+) et (\d+) mois avant la fin du bail\. Donc, pour les baux se terminant le 30 juin, l'avis doit être donné entre le 1 ?er janvier et le 31 mars\./.exec(t);
  if (!a || !b) return null;
  return {
    long: [+a[1], +a[2]], court: [+a[3], +a[4]], indetermine: [+a[5], +a[6]],
    exemples: [["long", "2025-06-30", "2025-01-01", "2025-03-31"], ["court", "2025-11-30", "2025-09-30", "2025-10-31"], ["indetermine", "2025-05-30", "2025-03-30", "2025-04-30"]],
    locataire: { indetermine: [1, 2], long: [+b[1], +b[2]] },
  };
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const pdf = async (url) => pdfTexte(await lecteur(url, { binaire: true }));
  return {
    tal819: await essai("TAL, avis TAL-819", async () => parseTal819(await pdf(u.tal819))),
    talQr: await essai("TAL, questions et réponses", async () => parseQr(await pdf(u.talQr))),
    educaloi: await essai("Éducaloi, renouvellement de bail", async () => parseEducaloi(htmlTexte(await lecteur(u.educaloi)))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { tal819: parseTal819(r("bail-tal819.txt")), talQr: parseQr(r("bail-tal-qr.txt")), educaloi: parseEducaloi(r("bail-educaloi.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));
/** La table ne change que si les documents officiels disent autre chose, ce que le contrôle refuse : le candidat est la table actuelle (date vérifiée mise à jour). */
export function candidat(sources, precedent, annee, jour) {
  return { ...copie(precedent), verifie: jour };
}

export function controler({ sources, precedent: p }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { tal819, talQr, educaloi } = sources;
  if (!tal819) { raisons.push("source officielle illisible : avis TAL-819 du Tribunal administratif du logement (PDF changé ?)"); return { raisons, avertissements, recoupes, nonRecoupes }; }
  if (!talQr) raisons.push("source officielle illisible : questions et réponses du TAL sur l'augmentation de loyer");
  if (!educaloi) raisons.push("source illisible : page d'Éducaloi sur le renouvellement de bail");
  if (!talQr || !educaloi) return { raisons, avertissements, recoupes, nonRecoupes };
  const meme = (nomR, a, b) => (JSON.stringify(a) === JSON.stringify(b) ? recoupes.push(`${nomR} : le document dit la même chose que la table`) : raisons.push(`écart suspect : ${nomR} : le document dit ${JSON.stringify(a)}, la table ${JSON.stringify(b)}`));
  const a = p.avis;
  meme("délais de l'avis du locateur (TAL-819 : 12 mois ou plus, moins de 12 mois, durée indéterminée, chambre)", { long: tal819.long, court: tal819.court, indetermine: tal819.indetermine, chambre: tal819.chambre }, { long: [a.long.minMois, a.long.maxMois], court: [a.court.minMois, a.court.maxMois], indetermine: [a.indetermine.minMois, a.indetermine.maxMois], chambre: [a.chambre.minJours, a.chambre.maxJours] });
  meme("délai de réponse du locataire et de demande au Tribunal (TAL-819)", { reponseMois: tal819.reponseMois, tribunalMois: tal819.tribunalMois }, { reponseMois: p.reponseMois, tribunalMois: p.tribunalMois });
  meme("délai de réponse du locataire (questions et réponses du TAL, exemple du 15 janvier au 15 février)", talQr.reponseMois, p.reponseMois);
  meme("délais de l'avis du locateur (Éducaloi)", { long: educaloi.long, court: educaloi.court, indetermine: educaloi.indetermine }, { long: tal819.long, court: tal819.court, indetermine: tal819.indetermine });
  meme("avis du locataire qui quitte (Éducaloi : 12 mois ou plus, durée indéterminée)", educaloi.locataire, { indetermine: [a.indetermine.minMois, a.indetermine.maxMois], long: [a.long.minMois, a.long.maxMois] });
  meme("types de bail couverts pour le locataire", p.locataireTypes, ["long", "indetermine"]);
  nonRecoupes.push("avis du locataire qui quitte : Éducaloi est la seule source (le TAL ne publie un tableau que pour le locateur) ; seuls les baux de 12 mois ou plus et à durée indéterminée sont couverts");
  nonRecoupes.push("comptage des jours : Éducaloi donne des exemples dont deux dépassent d'un jour le comptage prudent de l'outil (30 septembre au lieu du 1er octobre ; 30 avril au lieu du 29) ; ce comptage est vérifié par test-tables-lot3.mjs, qui exige que la fenêtre de l'outil soit comprise dans celle d'Éducaloi");
  nonRecoupes.push("Code civil du Québec, art. 1942, 1944, 1945, 1947 (LégisQuébec refuse les robots) : le texte de loi n'est pas lu ; la reprise de logement, la subdivision et l'éviction (autres délais) ne sont pas couvertes");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const J = (o) => JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/^\{/, "{ ").replace(/\}$/, " }");
  return `/**
 * Délais d'un bail de logement au Québec pour /delais-bail : avis de modification (hausse de loyer) du locateur, réponse du
 * locataire, demande du locateur au Tribunal administratif du logement (TAL). Ce sont des règles du Code civil du Québec
 * (art. 1942, 1945 et 1947), reprises dans l'avis TAL-819 du Tribunal : maj/maj.mjs (voir maj/README.md) relit chaque année les
 * documents du TAL et REFUSE toute mise à jour si leur texte ne dit plus la même chose que la table. Constante globale du Worker :
 * \`BAIL\`. avis : de minMois à maxMois mois (de minJours à maxJours jours pour la chambre) avant la fin du bail (avant la date de la
 * modification pour un bail à durée indéterminée). locataireTypes : les baux pour lesquels l'avis du locataire qui quitte est
 * couvert (Éducaloi). Dates seulement : aucun conseil juridique.
 */
const BAIL = {
  verifie: ${JSON.stringify(T.verifie)},
  avis: {
${Object.entries(T.avis).map(([k, v]) => `    ${k}: ${J(v)},`).join("\n")}
  },
  locataireTypes: ${JSON.stringify(T.locataireTypes).replace(/,/g, ", ")},
  reponseMois: ${T.reponseMois},
  tribunalMois: ${T.tribunalMois},
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
