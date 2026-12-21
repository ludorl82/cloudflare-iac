#!/usr/bin/env node
// Mise à jour annuelle des tables de tu.pitonnes.ca. Voir README.md.
//
//   node maj/maj.mjs impots|electricite|bienvenue|celi|garde|tal|rqap|ae|enfants|maison|vacances|emprunt|bail [--annee=AAAA] [--date=AAAA-MM-JJ] [--fixtures=DIR] [--ecrire] [--rapport=FICHIER]
//
// Sortie : un rapport JSON { resultat: "inchange" | "maj" | "refuse" | "erreur", raisons, ... } et un code de retour :
//   0 = rien à changer, ou mise à jour prête (écrite avec --ecrire) ;  2 = REFUSÉ (écart suspect : alerte) ;
//   1 = erreur (source illisible, etc. : alerte). Sans --ecrire, rien n'est modifié (essai à blanc).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { egal } from "./lib.mjs";
import * as I from "./impots.mjs";
import * as E from "./electricite.mjs";
import * as Bienvenue from "./bienvenue.mjs";
import * as Celi from "./celi.mjs";
import * as Garde from "./garde.mjs";
import * as Tal from "./tal.mjs";
import * as Rqap from "./rqap.mjs";
import * as Ae from "./ae.mjs";
import * as Enfants from "./enfants.mjs";
import * as Maison from "./maison.mjs";
import * as Vacances from "./vacances.mjs";
import * as Emprunt from "./emprunt.mjs";
import * as Bail from "./bail.mjs";

// Les autres tables : un module par table, même interface (voir README.md, « Ajouter une table annuelle »).
export const AUTRES = { bienvenue: Bienvenue, celi: Celi, garde: Garde, tal: Tal, rqap: Rqap, ae: Ae, enfants: Enfants, maison: Maison, vacances: Vacances, emprunt: Emprunt, bail: Bail };
export const TABLES = ["impots", "electricite", ...Object.keys(AUTRES)];

const ici = dirname(fileURLToPath(import.meta.url));
const telepitpit = dirname(ici);

const charger = (fichier, nom) => new Function(`${readFileSync(join(telepitpit, fichier), "utf8")}\n;return ${nom};`)();
const sansVolatile = (t) => { const c = JSON.parse(JSON.stringify(t)); delete c.verifie; delete c.sources; return c; };
function aplatir(o, p = "", out = {}) { if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) aplatir(v, p ? `${p}.${k}` : k, out); else out[p] = o; return out; }
function difference(avant, apres) {
  const a = aplatir(sansVolatile(avant)), b = aplatir(sansVolatile(apres)), d = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!egal(a[k], b[k])) d.push(`${k} : ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`);
  return d;
}

// Lecture des documents enregistrés (essai à blanc et tests) : mêmes analyseurs que sur le réseau.
export function impotsDepuisDossier(dir, annee) {
  const r = (f) => { try { return readFileSync(join(dir, f), "utf8"); } catch { return null; } };
  const officiel = { t4032: {} };
  const jeu = JSON.parse(r(`dataset-ca-tax-${annee}.json`));
  officiel.cra = I.parseCraPaliers(r(`cra-paliers-${annee}.html`), annee);
  officiel.t4127 = I.parseT4127(r(`t4127-juillet-${annee}.html`));
  officiel.ae = I.parseAe(r(`cra-ae-taux.html`), annee);
  officiel.rpc = I.parseRpc(r(`cra-rpc-taux.html`), annee);
  officiel.financesQc = I.parseFinancesQc(r(`fq-regime-impot-${annee}.txt`), annee);
  for (const code of I.CODES) { const h = r(`t4032-${code.toLowerCase()}-janvier-${annee}.html`); if (h) officiel.t4032[code] = I.parseT4032(h, annee); }
  return { jeu, officiel, erreurs: [] };
}
export function electriciteDepuisDossier(dir) {
  const r = (f) => readFileSync(join(dir, f), "utf8");
  return { grille: E.parseGrille(r("hq-grille-2026.txt")), tarifs: E.parseTarifs(r("hq-tarifs-2026-extrait.txt")), erreurs: [] };
}

export function autreDepuisDossier(table, dir) {
  return AUTRES[table].depuisDossier(dir, (p) => readFileSync(p, "utf8"));
}

/** Le cœur : sources -> candidat -> contrôles -> rapport. `sources` vient du réseau ou d'un dossier. */
export function traiter(table, { precedent, sources, annee, jour, acceptes = [] }) {
  const rapport = { table, annee, jour, resultat: "refuse", raisons: [], avertissements: [], recoupes: [], nonRecoupes: [], diff: [], erreurs: sources.erreurs ?? [] };
  let candidat, ctl;
  if (table === "impots") {
    if (!sources.jeu) { rapport.resultat = "erreur"; rapport.raisons.push("jeu de données illisible ou absent pour " + annee); return { rapport }; }
    try { candidat = I.candidatDepuisJeu(sources.jeu, precedent, annee, jour); } catch (e) { rapport.raisons.push("jeu de données inutilisable : " + e.message); return { rapport }; }
    ctl = I.controlerImpots({ jeu: sources.jeu, candidat, precedent, officiel: sources.officiel, annee, jour, acceptes });
    for (const [code, note] of Object.entries(ctl.notes ?? {})) if (candidat.provinces[code]) candidat.provinces[code].avertissement = note;
  } else if (AUTRES[table]) {
    const M = AUTRES[table];
    if (!sources[M.principal]) { rapport.resultat = "erreur"; rapport.raisons.push(`${M.nom} : source principale illisible`); return { rapport }; }
    try { candidat = M.candidat(sources, precedent, annee, jour); } catch (e) { rapport.raisons.push(`${M.nom} : table impossible à construire (${e.message})`); return { rapport }; }
    ctl = M.controler({ sources, candidat, precedent, annee, jour, contexte: { IMPOTS: charger("impots-tables.js", "IMPOTS") } });
  } else {
    if (!sources.grille) { rapport.resultat = "erreur"; rapport.raisons.push("grille tarifaire illisible"); return { rapport }; }
    candidat = E.candidatElectricite(sources.grille, precedent, annee, jour);
    ctl = E.controlerElectricite({ grille: sources.grille, tarifs: sources.tarifs, candidat, precedent, annee });
  }
  Object.assign(rapport, { raisons: ctl.raisons, avertissements: ctl.avertissements, recoupes: ctl.recoupes, nonRecoupes: ctl.nonRecoupes });
  if (ctl.raisons.length) return { rapport, candidat };
  rapport.diff = difference(precedent, candidat);
  const memeAnnee = (AUTRES[table] ? AUTRES[table].anneeDe(precedent, annee) : table === "impots" ? precedent.annee : +precedent.entreEnVigueur.slice(0, 4)) === annee;
  rapport.resultat = rapport.diff.length === 0 && memeAnnee ? "inchange" : "maj";
  if (table === "impots" && precedent.annee !== annee && !rapport.diff.some((l) => l.startsWith("annee"))) rapport.diff.unshift(`annee : ${precedent.annee} → ${annee}`);
  return { rapport, candidat };
}

async function principal() {
  const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=");
  const table = process.argv[2];
  if (!TABLES.includes(table)) { console.error(`usage : maj.mjs ${TABLES.join("|")} [--annee=] [--date=] [--fixtures=DIR] [--ecrire] [--rapport=FICHIER]`); process.exit(1); }
  const jour = arg("date") ?? new Date().toISOString().slice(0, 10);
  // Impôt : l'année en cours (on fait la mise à jour en janvier). Tarif D : l'année du dernier 1er avril passé.
  const anneeDefaut = AUTRES[table] ? AUTRES[table].anneeDefaut(jour) : table === "electricite" && +jour.slice(5, 7) < 4 ? +jour.slice(0, 4) - 1 : +jour.slice(0, 4);
  const annee = +(arg("annee") ?? anneeDefaut);
  const fichier = AUTRES[table] ? AUTRES[table].fichier : table === "impots" ? "impots-tables.js" : "tarif-electricite.js";
  const precedent = charger(fichier, AUTRES[table] ? AUTRES[table].constante : table === "impots" ? "IMPOTS" : "TARIF_D");
  const acceptes = JSON.parse(readFileSync(join(ici, "ecarts-acceptes.json"), "utf8"));
  let sources;
  try {
    const dir = arg("fixtures");
    sources = dir ? (AUTRES[table] ? autreDepuisDossier(table, dir) : table === "impots" ? impotsDepuisDossier(dir, annee) : electriciteDepuisDossier(dir)) : AUTRES[table] ? await AUTRES[table].charger(annee) : table === "impots" ? await I.chargerImpots(annee) : await E.chargerElectricite();
  } catch (e) { sources = { erreurs: [`chargement : ${e.message}`] }; }
  const { rapport, candidat } = traiter(table, { precedent, sources, annee, jour, acceptes });
  if (rapport.resultat === "maj" && process.argv.includes("--ecrire")) {
    writeFileSync(join(telepitpit, fichier), AUTRES[table] ? AUTRES[table].ecrire(candidat) : table === "impots" ? I.ecrireImpots(candidat) : E.ecrireElectricite(candidat));
    rapport.ecrit = fichier;
  }
  if (arg("rapport")) writeFileSync(arg("rapport"), JSON.stringify(rapport, null, 2) + "\n");
  console.log(JSON.stringify(rapport, null, 2));
  process.exit(rapport.resultat === "erreur" ? 1 : rapport.resultat === "refuse" ? 2 : 0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await principal();
