// Mise à jour annuelle de vacances-tables.js (vacances annuelles et jours fériés du Québec).
//
// Ce sont des règles de loi (Loi sur les normes du travail) : chaque année, on relit les trois pages de la CNESST et on REFUSE toute mise
// à jour si leur texte ne dit plus la même chose que la table (pas de table inventée : une règle changée est une décision de personne).
//   - vacances annuelles : le tableau « durée du service continu / vacances / indemnité » et l'année de référence (1er mai au 30 avril) ;
//   - jours fériés : la liste des huit jours et leurs règles de date ;
//   - paie d'un jour férié : 1/20 du salaire gagné pendant les 4 semaines complètes de paie précédentes.
// Le texte de loi (LégisQuébec) refuse les robots : il n'est pas lu (dit dans « non recoupés »).
import { htmlTexte, lire } from "./lib.mjs";

export const nom = "Vacances et jours fériés";
export const fichier = "vacances-tables.js";
export const principal = "vacances";
export const constante = "VACANCES";
export const anneeDe = (T, annee) => annee;
export const anneeDefaut = (jour) => +jour.slice(0, 4);

export const urls = () => ({
  vacances: "https://cnesst.gouv.qc.ca/fr/conditions-travail/conges/vacances-annuelles",
  liste: "https://www.cnesst.gouv.qc.ca/fr/conditions-travail/conges/jours-feries/liste-jours-feries",
  feries: "https://www.cnesst.gouv.qc.ca/fr/conditions-travail/conges/jours-feries",
});
const norm = (t) => t.replace(/[’‘]/g, "'").replace(/[   ]/g, " ").replace(/\s+/g, " ").replace(/ ([,.;)])/g, "$1").replace(/\( /g, "(");

/** CNESST, vacances : { paliers: [[semaines, taux], ×3], moinsUnAn: { semaines max }, reference: [debut, fin] }. */
export function parseVacances(texte) {
  const t = norm(texte);
  const m = /Moins de 1 an 1 jour par mois complet de service continu \(maximum de (\d+) semaines\) (\d+) % du salaire brut 1 an à 3 ans (\d+) semaines continues (\d+) % du salaire brut 3 ans (\d+) semaines continues (\d+) % du salaire brut/.exec(t);
  const r = /l'année de référence s'étend du (1 ?er mai) au (30 avril)/.exec(t);
  if (!m || !r) return null;
  return { paliers: [[+m[1], +m[2] / 100], [+m[3], +m[4] / 100], [+m[5], +m[6] / 100]], reference: [r[1].replace(" ", ""), r[2]] };
}

/** CNESST, liste des jours fériés : les huit règles dans l'ordre, ou null si le texte a changé. */
export function parseListe(texte) {
  const t = norm(texte);
  const m = /Les jours fériés sont : le 1 ?er janvier \(jour de l'An\) le Vendredi saint ou le lundi de Pâques, au choix de l'employeur le lundi qui précède le 25 mai \(Journée nationale des patriotes\) le 24 juin \(fête nationale du Québec, des règles particulières s'appliquent\) le 1 ?er juillet \(fête du Canada\) ou, si cette date tombe un dimanche, le 2 juillet le 1 ?er lundi de septembre \(fête du Travail\) le 2 ?e lundi d'octobre \(Action de grâces\) le 25 décembre \(jour de Noël\)/.exec(t);
  return m ? ["an", "paques", "patriotes", "fete-nationale", "fete-canada", "travail", "action-de-grace", "noel"] : null;
}

/** CNESST, jours fériés : { nombre, fraction, semaines } d'après « 8 congés fériés » et « 1/20 du salaire gagné au cours des 4 semaines complètes de paye ». */
export function parseFerie(texte) {
  const t = norm(texte);
  const a = /ont (\d+) congés fériés payés au Québec/.exec(t), b = /égale à 1\/(\d+) du salaire gagné au cours des (\d+) semaines complètes de paye précédant la semaine du congé/.exec(t);
  return a && b ? { nombre: +a[1], fraction: 1 / +b[1], semaines: +b[2] } : null;
}

export async function charger(annee, lecteur = lire) {
  const u = urls(), erreurs = [], essai = async (nomSource, f) => { try { return await f(); } catch (e) { erreurs.push(`${nomSource} : ${e.message}`); return null; } };
  const texte = async (url) => htmlTexte(await lecteur(url));
  return {
    vacances: await essai("CNESST, vacances annuelles", async () => parseVacances(await texte(u.vacances))),
    liste: await essai("CNESST, liste des jours fériés", async () => parseListe(await texte(u.liste))),
    feries: await essai("CNESST, jours fériés (indemnité)", async () => parseFerie(await texte(u.feries))),
    erreurs,
  };
}

export function depuisDossier(dir, lireFichier) {
  const r = (f) => lireFichier(`${dir}/${f}`);
  return { vacances: parseVacances(r("vac-vacances.txt")), liste: parseListe(r("vac-feries-liste.txt")), feries: parseFerie(r("vac-feries.txt")), erreurs: [] };
}

const copie = (x) => JSON.parse(JSON.stringify(x));
/** La table ne change que si les pages officielles disent autre chose, ce que le contrôle refuse : le candidat est la table actuelle (date vérifiée mise à jour). */
export function candidat(sources, precedent, annee, jour) {
  return { ...copie(precedent), verifie: jour };
}

export function controler({ sources, precedent: p }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  const { vacances, liste, feries } = sources;
  if (!vacances) raisons.push("source officielle illisible : page des vacances annuelles de la CNESST (mise en page changée ?)");
  if (!liste) raisons.push("source officielle illisible : liste des jours fériés de la CNESST (mise en page ou liste changée ?)");
  if (!feries) raisons.push("source officielle illisible : page des jours fériés de la CNESST (paie d'un jour férié)");
  if (!vacances || !liste || !feries) return { raisons, avertissements, recoupes, nonRecoupes };
  const meme = (nomR, a, b) => (JSON.stringify(a) === JSON.stringify(b) ? recoupes.push(`${nomR} : la page officielle dit la même chose que la table`) : raisons.push(`écart suspect : ${nomR} : la page officielle dit ${JSON.stringify(a)}, la table ${JSON.stringify(b)}`));
  meme("vacances (semaines et taux de chaque palier)", vacances.paliers, p.paliers.map((x) => [x.semaines, x.taux]));
  meme("année de référence", vacances.reference, [p.reference.debut, p.reference.fin]);
  meme("jours fériés (les huit règles, dans l'ordre)", liste, p.feries.map((f) => f.id));
  meme("paie d'un jour férié", { nombre: feries.nombre, fraction: feries.fraction, semaines: feries.semaines }, { nombre: p.feries.length, fraction: p.ferie.fraction, semaines: p.ferie.semaines });
  nonRecoupes.push("Loi sur les normes du travail (LégisQuébec refuse les robots) : les articles 60 à 62 et 66 à 77 ne sont pas lus ; la CNESST est la seule source");
  nonRecoupes.push("heures supplémentaires exclues du salaire de référence d'un jour férié : la page de la CNESST ne le dit pas, la règle vient de la loi (non lue)");
  nonRecoupes.push("règles de dates (lundi qui précède le 25 mai, 1er juillet reporté au 2 s'il tombe un dimanche, Pâques) : recoupées d'après le texte de la liste ; le calcul des dates est vérifié par des dates connues dans test-tables-lot3.mjs");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrire(T) {
  const J = (o) => JSON.stringify(o).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/^\{/, "{ ").replace(/\}$/, " }");
  return `/**
 * Vacances annuelles et jours fériés du Québec pour /vacances-feries : ce sont des règles de loi (Loi sur les normes du
 * travail), qui changent rarement. maj/maj.mjs (voir maj/README.md) relit chaque année les pages de la CNESST et REFUSE
 * toute mise à jour si leur texte ne dit plus la même chose que la table. Constante globale du Worker : \`VACANCES\`.
 * paliers : durée de service continu à la fin de l'année de référence [deAns, aAns[, semaines de vacances (au plus pour moins
 * d'un an : 1 jour par mois complet), taux de l'indemnité sur le salaire brut. ferie : indemnité d'un jour férié = \`fraction\`
 * du salaire gagné pendant les \`semaines\` semaines complètes de paie précédant la semaine du congé.
 * feries : regle = fixe (mois, jour) ; paques (Vendredi saint ou lundi de Pâques, au choix de l'employeur) ; lundi-avant
 * (lundi qui précède le mois/jour) ; lundi-rang (Nième lundi du mois) ; fixe-ou-lendemain (jour fixe, ou le lendemain si dimanche).
 */
const VACANCES = {
  verifie: ${JSON.stringify(T.verifie)},
  reference: ${J(T.reference)},
  paliers: [
${T.paliers.map((x) => `    ${J(x)},`).join("\n")}
  ],
  ferie: ${J(T.ferie)},
  feries: [
${T.feries.map((x) => `    ${J(x)},`).join("\n")}
  ],
  source: [
${T.source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}
  ],
};
`;
}
