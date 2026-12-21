// Tests de la mise à jour annuelle des tables du lot 3 (vacances et jours fériés, règles du prêt hypothécaire, délais d'un bail) :
// `node live/workers/telepitpit/test-maj-lot3.mjs`. Hors ligne : les analyseurs lisent des copies réelles des pages officielles de
// novembre 2026 (maj/fixtures/), et les contrôles sont exercés par des falsifications (un seul chiffre change) et par des scénarios.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as Vac from "./maj/vacances.mjs";
import * as Emp from "./maj/emprunt.mjs";
import * as Bai from "./maj/bail.mjs";
import { autreDepuisDossier, traiter } from "./maj/maj.mjs";
import { verifierLot3 } from "./test-tables-lot3.mjs";

// maj/fixtures/ (des copies de documents officiels) n'est pas dans le dépôt public : sans ce dossier le test est
// sauté, et il roule au complet dans cloudflare-iac-private, où le dossier est posé sur l'arbre avant les tests.
import { existsSync as _fixturesLa } from "node:fs";
if (!_fixturesLa(join(dirname(fileURLToPath(import.meta.url)), "maj/fixtures"))) {
  console.log("test-maj-lot3.mjs : maj/fixtures absent (dépôt public), test sauté");
  process.exit(0);
}

const d = dirname(fileURLToPath(import.meta.url)), F = join(d, "maj/fixtures"), lire = (f) => readFileSync(join(d, f), "utf8"), fx = (f) => lire("maj/fixtures/" + f);
// Les « tables actuelles » de ces tests sont des copies figées de celles de novembre 2026 : quand la mise à jour annuelle réécrit les vraies tables,
// ces tests continuent de comparer les pages de 2026 aux tables de 2026.
const tbl = (f, c) => new Function(`${fx(f)};return ${c};`)(), vivant = (f, c) => new Function(`${lire(f)};return ${c};`)();
const VAC = tbl("vacances-tables-2026.js", "VACANCES"), EMP = tbl("emprunt-tables-2026.js", "EMPRUNT"), BAI = tbl("bail-tables-2026.js", "BAIL");
const clone = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };
const jour = "2026-11-13";
const essai = (table, precedent, sources, annee = 2026, j = jour) => traiter(table, { precedent, sources, annee, jour: j, acceptes: [] });
const refuse = (r, motif) => { assert.equal(r.rapport.resultat, "refuse", JSON.stringify(r.rapport.raisons)); assert.ok(r.rapport.raisons.some((x) => motif.test(x)), `raison attendue ${motif} : ${JSON.stringify(r.rapport.raisons)}`); };
const erreur = (r) => assert.equal(r.rapport.resultat, "erreur", JSON.stringify(r.rapport)); // la source principale ne se lit plus : erreur, rien n'est écrit
const src = (table, f = () => {}) => { const s = autreDepuisDossier(table, F); f(s); return s; };
// Une source dont UN passage du texte change : les analyseurs relisent le texte modifié
const faux = (table, fichier, de, vers) => { const M = { vacances: Vac, emprunt: Emp, bail: Bai }[table], texte = fx(fichier); assert.ok(texte.includes(de), `« ${de} » absent de ${fichier}`); const s = src(table); const nomChamp = Object.entries({ "vac-vacances.txt": "vacances", "vac-feries-liste.txt": "liste", "vac-feries.txt": "feries", "emp-osfi.txt": "osfi", "emp-exigences.txt": "exigences", "emp-primes.txt": "primes", "emp-fcac.txt": "acfc", "bail-tal819.txt": "tal819", "bail-tal-qr.txt": "talQr", "bail-educaloi.txt": "educaloi" }).find(([f]) => f === fichier)[1]; const fn = { vacances: M.parseVacances, liste: M.parseListe, feries: M.parseFerie, osfi: M.parseOsfi, exigences: M.parseExigences, primes: M.parsePrimes, acfc: M.parseAcfc, tal819: M.parseTal819, talQr: M.parseQr, educaloi: M.parseEducaloi }[nomChamp]; s[nomChamp] = fn(texte.replace(de, vers)); return s; };

// --- Analyseurs : les vraies pages ---
t("CNESST : vacances (2 semaines à 4 %, 3 semaines à 6 %), année de référence, huit jours fériés, 1/20 des 4 semaines", () => {
  assert.deepEqual(Vac.parseVacances(fx("vac-vacances.txt")), { paliers: [[2, 0.04], [2, 0.04], [3, 0.06]], reference: ["1er mai", "30 avril"] });
  assert.deepEqual(Vac.parseListe(fx("vac-feries-liste.txt")), ["an", "paques", "patriotes", "fete-nationale", "fete-canada", "travail", "action-de-grace", "noel"]);
  assert.deepEqual(Vac.parseFerie(fx("vac-feries.txt")), { nombre: 8, fraction: 0.05, semaines: 4 });
  for (const f of [Vac.parseVacances, Vac.parseListe, Vac.parseFerie]) assert.equal(f("rien"), null);
});
t("BSIF, SCHL, ACFC : test de résistance, ABD et ATD, plafond assurable, mise de fonds, primes", () => {
  assert.deepEqual(Emp.parseOsfi(fx("emp-osfi.txt")), { majoration: 0.02, plancher: 0.0525 });
  assert.deepEqual(Emp.parseExigences(fx("emp-exigences.txt")), { abd: 0.39, atd: 0.44, plafondAssurable: 1500000, taux1: 0.05, tranche: 500000, taux2: 0.1 });
  assert.deepEqual(Emp.parsePrimes(fx("emp-primes.txt")), [[0.85, 0.028], [0.9, 0.031], [0.95, 0.04]]);
  assert.deepEqual(Emp.parseAcfc(fx("emp-fcac.txt")), { taux1: 0.05, tranche: 500000, taux2: 0.1, plafondAssurable: 1500000, sansAssurance: 0.2 });
  for (const f of [Emp.parseOsfi, Emp.parseExigences, Emp.parsePrimes, Emp.parseAcfc]) assert.equal(f("rien"), null);
});

// --- Régression : les documents de novembre 2026 redonnent EXACTEMENT les tables en place ---
t("les sources officielles redonnent les deux tables actuelles (« inchangé », aucun refus) ; ce qui n'est pas recoupé est dit", () => {
  for (const [table, P, min] of [["vacances", VAC, 4], ["emprunt", EMP, 6], ["bail", BAI, 6]]) { const r = essai(table, P, src(table)).rapport; assert.equal(r.resultat, "inchange", table + " " + JSON.stringify(r.raisons)); assert.ok(r.recoupes.length >= min, table); assert.ok(r.nonRecoupes.length >= 3, table); assert.deepEqual(r.diff, []); }
});
t("le générateur est fidèle : écrire la table actuelle redonne le fichier tel quel ; les propriétés valent pour les fichiers écrits", () => {
  assert.equal(Vac.ecrire(VAC), fx("vacances-tables-2026.js")); assert.equal(Emp.ecrire(EMP), fx("emprunt-tables-2026.js")); assert.equal(Bai.ecrire(BAI), fx("bail-tables-2026.js")); assert.equal(Bai.ecrire(vivant("bail-tables.js", "BAIL")), lire("bail-tables.js"));
  assert.equal(Vac.ecrire(vivant("vacances-tables.js", "VACANCES")), lire("vacances-tables.js")); assert.equal(Emp.ecrire(vivant("emprunt-tables.js", "EMPRUNT")), lire("emprunt-tables.js"));
  verifierLot3({ vacances: Vac.ecrire(VAC), emprunt: Emp.ecrire(EMP), bail: Bai.ecrire(BAI), calculs: lire("calculs.js") });
});

// --- Falsifications : un seul chiffre change dans une page officielle => REFUSÉ, rien n'est écrit ---
t("vacances : un taux, une durée, l'année de référence, la liste des jours fériés ou le 1/20 qui changent sont refusés", () => {
  refuse(essai("vacances", VAC, faux("vacances", "vac-vacances.txt", "3 ans 3 semaines continues 6 % du salaire brut", "3 ans 3 semaines continues 7 % du salaire brut")), /vacances/);
  refuse(essai("vacances", VAC, faux("vacances", "vac-vacances.txt", "1 an à 3 ans 2 semaines continues", "1 an à 3 ans 3 semaines continues")), /vacances/);
  erreur(essai("vacances", VAC, faux("vacances", "vac-vacances.txt", "du 1 er mai au 30 avril", "du 1 er juin au 31 mai")));
  refuse(essai("vacances", VAC, faux("vacances", "vac-feries-liste.txt", "le 25 décembre (jour de Noël)", "le 26 décembre (lendemain de Noël)")), /liste des jours fériés/);
  refuse(essai("vacances", VAC, faux("vacances", "vac-feries.txt", "égale à 1/20 du salaire", "égale à 1/25 du salaire")), /paie d'un jour férié/);
  refuse(essai("vacances", VAC, faux("vacances", "vac-feries.txt", "gagné au cours des 4 semaines", "gagné au cours des 8 semaines")), /paie d'un jour férié/);
  refuse(essai("vacances", VAC, faux("vacances", "vac-feries.txt", "ont 8 congés fériés payés", "ont 9 congés fériés payés")), /paie d'un jour férié/);
  const p = clone(VAC); p.paliers[2].taux = 0.07; refuse(essai("vacances", p, src("vacances")), /vacances \(semaines et taux/);
});
t("emprunt : le plancher ou le tampon du test de résistance, un ratio, le plafond, la mise de fonds ou une prime qui changent sont refusés", () => {
  erreur(essai("emprunt", EMP, faux("emprunt", "emp-osfi.txt", "plus 2% or 5.25%", "plus 2% or 5.5%"))); // la page se contredit : illisible
  erreur(essai("emprunt", EMP, faux("emprunt", "emp-osfi.txt", "Currently set at 5.25%", "Currently set at 5.5%")));
  const o = faux("emprunt", "emp-osfi.txt", "plus 2% or 5.25%", "plus 2% or 5.5%"); assert.equal(o.osfi, null);
  { const m = clone(EMP); m.resistance.plancher = 0.055; const ok = essai("emprunt", m, src("emprunt")); refuse(ok, /test de résistance/); } // la table dit 5,5 %, la page 5,25 %
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-exigences.txt", "more than 39%*", "more than 40%*")), /ratios/);
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-exigences.txt", "be more than 44%*", "be more than 45%*")), /ratios|illisible/);
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-exigences.txt", "must be below $1,500,000", "must be below $2,000,000")), /prix maximal/);
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-exigences.txt", "10% for the remaining portion", "15% for the remaining portion")), /mise de fonds minimale/);
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-fcac.txt", "$1.5 million or more 20% of", "$1.5 million or more 25% of")), /ACFC/);
  refuse(essai("emprunt", EMP, faux("emprunt", "emp-primes.txt", "85.01% to 90% 3.10%", "85.01% to 90% 3.25%")), /primes/);
  const p = clone(EMP); p.ratios.abd = 0.42; refuse(essai("emprunt", p, src("emprunt")), /ratios/);
});
t("source illisible ou absente : rien n'est écrit, c'est un REFUS (ou une erreur), jamais une table inventée", () => {
  for (const [table, P, champ] of [["vacances", VAC, "vacances"], ["vacances", VAC, "liste"], ["vacances", VAC, "feries"], ["emprunt", EMP, "exigences"], ["emprunt", EMP, "primes"], ["emprunt", EMP, "acfc"]]) {
    const r = essai(table, P, src(table, (s) => { s[champ] = null; })), principale = champ === (table === "vacances" ? "vacances" : "osfi");
    assert.equal(r.rapport.resultat, principale ? "erreur" : "refuse", table + champ); assert.ok(r.rapport.raisons.some((x) => /illisible/.test(x)), table + champ + " " + JSON.stringify(r.rapport.raisons));
  }
  assert.equal(essai("vacances", VAC, { vacances: null, liste: null, feries: null, erreurs: [] }).rapport.resultat, "erreur");
});
// --- Délais d'un bail ---
t("TAL-819, questions et réponses du TAL, Éducaloi : tableau des délais (chambre comprise), un mois, exemples de dates, avis du locataire", () => {
  assert.deepEqual(Bai.parseTal819(fx("bail-tal819.txt")), { long: [3, 6], court: [1, 2], indetermine: [1, 2], chambre: [10, 20], reponseMois: 1, tribunalMois: 1 });
  assert.deepEqual(Bai.parseQr(fx("bail-tal-qr.txt")), { reponseMois: 1, exemple: true });
  const e = Bai.parseEducaloi(fx("bail-educaloi.txt")); assert.deepEqual([e.long, e.court, e.indetermine], [[3, 6], [1, 2], [1, 2]]); assert.deepEqual(e.locataire, { indetermine: [1, 2], long: [3, 6] }); assert.equal(e.exemples.length, 3);
  for (const f of [Bai.parseTal819, Bai.parseQr, Bai.parseEducaloi]) assert.equal(f("rien"), null);
});
t("bail : un délai, le mois de réponse, la chambre, un exemple ou l'avis du locataire qui changent sont refusés ; un PDF illisible est une erreur", () => {
  refuse(essai("bail", BAI, faux("bail", "bail-tal819.txt", "Entre 3 et 6 mois avant la fin du bail", "Entre 2 et 6 mois avant la fin du bail")), /délais de l'avis du locateur/);
  refuse(essai("bail", BAI, faux("bail", "bail-tal819.txt", "Entre 10 et 20 jours", "Entre 15 et 30 jours")), /délais de l'avis du locateur/);
  refuse(essai("bail", BAI, faux("bail", "bail-tal819.txt", "1 mois de la réception de l’avis de modification", "2 mois de la réception de l’avis de modification")), /réponse du locataire/);
  refuse(essai("bail", BAI, faux("bail", "bail-tal-qr.txt", "Soit 1 mois", "Soit 2 mois")), /réponse du locataire/);
  refuse(essai("bail", BAI, faux("bail", "bail-educaloi.txt", "entre 3 et 6 mois avant la fin du bail. Donc", "entre 2 et 6 mois avant la fin du bail. Donc")), /avis du locataire qui quitte/);
  const p = clone(BAI); p.avis.long.minMois = 4; refuse(essai("bail", p, src("bail")), /délais de l'avis du locateur/);
  const q = clone(BAI); q.locataireTypes = ["long", "indetermine", "court"]; refuse(essai("bail", q, src("bail")), /types de bail/);
  for (const champ of ["talQr", "educaloi"]) { const r = essai("bail", BAI, src("bail", (s) => { s[champ] = null; })); assert.equal(r.rapport.resultat, "refuse", champ); assert.ok(r.rapport.raisons.some((x) => /illisible/.test(x)), champ); }
  assert.equal(essai("bail", BAI, src("bail", (s) => { s.tal819 = null; })).rapport.resultat, "erreur");
  assert.equal(Bai.anneeDefaut("2027-01-05"), 2027);
});
t("la date de vérification est mise à jour quand rien d'autre ne change (« inchangé » sans écriture)", () => {
  const r = essai("vacances", VAC, src("vacances"), 2026, "2026-12-01"); assert.equal(r.rapport.resultat, "inchange"); assert.equal(r.candidat.verifie, "2026-12-01"); assert.equal(Vac.anneeDefaut("2027-01-05"), 2027);
});
console.log(`\n${n} contrôles passés`);
