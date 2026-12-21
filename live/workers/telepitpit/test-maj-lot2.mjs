// Tests de la mise à jour annuelle des tables du lot 2 (loyer, RQAP, assurance-emploi, allocations pour enfants, maison neuve) :
// `node live/workers/telepitpit/test-maj-lot2.mjs`. Hors ligne : les analyseurs lisent des copies réelles des pages officielles de
// novembre 2026 (maj/fixtures/), et les contrôles sont exercés par des falsifications (un seul chiffre change) et par des scénarios.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as Tal from "./maj/tal.mjs";
import * as Rqap from "./maj/rqap.mjs";
import * as Ae from "./maj/ae.mjs";
import * as En from "./maj/enfants.mjs";
import * as Mai from "./maj/maison.mjs";
import { autreDepuisDossier, traiter } from "./maj/maj.mjs";
import { verifierQuebec } from "./test-tables-quebec.mjs";

// maj/fixtures/ (des copies de documents officiels) n'est pas dans le dépôt public : sans ce dossier le test est
// sauté, et il roule au complet dans cloudflare-iac-private, où le dossier est posé sur l'arbre avant les tests.
import { existsSync as _fixturesLa } from "node:fs";
if (!_fixturesLa(join(dirname(fileURLToPath(import.meta.url)), "maj/fixtures"))) {
  console.log("test-maj-lot2.mjs : maj/fixtures absent (dépôt public), test sauté");
  process.exit(0);
}

const d = dirname(fileURLToPath(import.meta.url)), F = join(d, "maj/fixtures"), lire = (f) => readFileSync(join(d, f), "utf8"), fx = (f) => lire("maj/fixtures/" + f);
// Les « tables actuelles » de ces tests sont des copies figées de celles de novembre 2026 (fixtures/*-tables-2026.js) : quand la mise à jour
// annuelle réécrit les vraies tables, ces tests continuent de comparer les pages de 2026 aux tables de 2026.
const tbl = (f, c) => new Function(`${fx(f)};return ${c};`)(), vivant = (f, c) => new Function(`${lire(f)};return ${c};`)();
const TAL = tbl("tal-tables-2026.js", "TAL"), RQAP = tbl("rqap-tables-2026.js", "RQAP"), AE = tbl("ae-tables-2026.js", "AE"), ENF = tbl("enfants-tables-2026.js", "ENFANTS"), MAI = tbl("maison-neuve-tables-2026.js", "MAISON");
const AUTRES = { bienvenue: fx("bienvenue-tables-2026.js"), celi: fx("celi-tables-2026.js"), garde: fx("garde-tables-2026.js"), calculs: lire("calculs.js") };
const clone = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };
const jour = "2026-11-12";
const essai = (table, precedent, sources, annee = 2026, j = jour) => traiter(table, { precedent, sources, annee, jour: j, acceptes: [] });
const refuse = (r, motif) => { assert.equal(r.rapport.resultat, "refuse", JSON.stringify(r.rapport.raisons)); assert.ok(r.rapport.raisons.some((x) => motif.test(x)), `raison attendue ${motif} : ${JSON.stringify(r.rapport.raisons)}`); };
const src = (table, f = () => {}) => { const s = autreDepuisDossier(table, F); f(s); return s; };

// --- Analyseurs : les vraies pages ---
t("TAL : pourcentages 2025 et 2026 ; avis repris par Québec.ca", () => {
  const x = Tal.parseTal(fx("tal-pourcentages.txt")); assert.deepEqual(x.annees, [2025, 2026]); assert.deepEqual(x[2026], { base: 0.031, services: 0.067, immobilisation: 0.05 }); assert.deepEqual(x[2025], { base: 0.045, services: 0.06, immobilisation: 0.05 });
  assert.deepEqual(Tal.parseAvis(fx("tal-avis-2026.txt")), { 2026: { base: 0.031, services: 0.067 }, 2025: { base: 0.045, services: 0.06 } }); assert.equal(Tal.parseTal("rien"), null);
});
t("RQAP : taux de 2025 et 2026 (salarié, employeur, autonome), revenu maximal, régimes", () => {
  const x = Rqap.parseTaux(fx("rqap-taux.txt")); assert.deepEqual(x.annees, [2025, 2026]); assert.deepEqual(x.salarie, { taux: [0.00494, 0.0043], max: [484.12, 442.9] }); assert.deepEqual(x.employeur.taux, [0.00692, 0.00602]); assert.deepEqual(x.autonome.max, [860.44, 786.92]);
  assert.deepEqual(Rqap.parseMaximum(fx("rqap-maximum.txt")), { 2025: 98000, 2026: 103000 });
  const r = Rqap.parseRegimes(fx("rqap-recapitulatif.txt")); assert.deepEqual(r.base.maternite, [18, 0.7]); assert.deepEqual(r.base.parentalesB, [25, 0.55]); assert.deepEqual(r.particulier.parentalesA, [25, 0.75]); assert.deepEqual(r.base.additionnelles, [4, 0.55]); assert.equal(r.particulier.seuilAdditionnel, 6); assert.equal(Rqap.parseTaux("rien"), null);
  for (const k of ["base", "particulier"]) for (const c of Object.keys(RQAP.regimes[k])) if (c !== "nom") assert.deepEqual(r[k][c], RQAP.regimes[k][c], k + " " + c);
});
t("AE : 55 %, maximum assurable de 68 900 $ depuis janvier 2026, 729 $ par semaine", () => { assert.deepEqual(Ae.parseMontant(fx("ae-montant.txt")), { taux: 0.55, annee: 2026, maximumAssurable: 68900, maximumHebdo: 729 }); assert.equal(Ae.parseMontant("rien"), null); });
t("Allocations : ACE (4 paliers de taux), Allocation famille de Retraite Québec et du CFFP", () => {
  const a = En.parseAce(fx("ace-combien.txt")); assert.deepEqual(a, { periode: "juillet 2026 à juin 2027", anneeBase: 2025, ...ENF.ace }); assert.equal(En.parseAce("rien"), null);
  const r = En.parseRetraite(fx("rq-allocation-famille.txt")); assert.deepEqual(r, { annee: 2026, indexation: 2.05, maximum: 3068, monoMaximum: 1077, minimum: 1221, monoMinimum: 430, scolaire: 127, handicapAnnuel: 2892 });
  const c = En.parseCffp(fx("af-cffp.txt")); assert.deepEqual(c, { periode: "juillet 2026 à juin 2027", anneeBase: 2025, maximum: 3068, minimum: 1221, monoMaximum: 1077, monoMinimum: 430, seuilCouple: 60398, seuilMono: 44032, taux: 0.04, scolaire: 127, handicapMensuel: 241 });
});
t("Maison neuve : ARC (première habitation, habitations neuves), Finances Québec (TVQ)", () => {
  const p = Mai.parsePremiere(fx("maison-tps-premiere.txt")); assert.deepEqual(p, { maximum: 50000, pleinJusqua: 1000000, nulA: 1500000, exemple: [1250000, 25000], exemplePourcentage: 50 });
  assert.deepEqual(Mai.parseHabitationsNeuves(fx("maison-tps-habitations-neuves.txt")), { nulA: 450000 }); assert.deepEqual(Mai.parseTvq(fx("maison-qst.txt")), { pleinJusqua: 200000, tauxRemboursement: 0.5, nulA: 300000, maximum: 9975 }); assert.equal(Mai.parseTvq("rien"), null);
});

// --- Régression : les documents de novembre 2026 redonnent EXACTEMENT les tables en place ---
t("les sources officielles redonnent les cinq tables actuelles (« inchangé », aucun refus) ; ce qui n'est pas recoupé est dit", () => {
  for (const [table, P] of [["tal", TAL], ["rqap", RQAP], ["ae", AE], ["enfants", ENF], ["maison", MAI]]) { const r = essai(table, P, src(table)).rapport; assert.equal(r.resultat, "inchange", table + " " + JSON.stringify(r.raisons)); assert.ok(r.recoupes.length >= 3, table); assert.ok(r.nonRecoupes.length >= 1, table); assert.deepEqual(r.diff, [], table); }
});
t("le générateur est fidèle : écrire la table actuelle redonne le fichier tel quel ; les propriétés valent pour les fichiers écrits", () => {
  const E = [[Tal, TAL, "tal-tables.js"], [Rqap, RQAP, "rqap-tables.js"], [Ae, AE, "ae-tables.js"], [En, ENF, "enfants-tables.js"], [Mai, MAI, "maison-neuve-tables.js"]];
  for (const [M, T, f] of E) { assert.equal(M.ecrire(T), fx(f.replace(".js", "-2026.js")), f); assert.equal(M.ecrire(vivant(f, { "tal-tables.js": "TAL", "rqap-tables.js": "RQAP", "ae-tables.js": "AE", "enfants-tables.js": "ENFANTS", "maison-neuve-tables.js": "MAISON" }[f])), lire(f), f + " (fichier en place)"); }
  verifierQuebec({ ...AUTRES, tal: Tal.ecrire(TAL), rqap: Rqap.ecrire(RQAP), ae: Ae.ecrire(AE), enfants: En.ecrire(ENF), maison: Mai.ecrire(MAI) });
});

// --- TAL ---
t("TAL : une colonne qui change, l'avis qui contredit, un pourcentage hors fenêtre, l'immobilisation changée, une page d'une autre année : refus", () => {
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal[2026].base = 0.032; })), /pas ceux de la table|ne donne pas les mêmes/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal[2025].base = 0.044; })), /colonne de 2025/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.avis[2026].services = 0.07; })), /avis du TAL/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal[2026].base = 0.09; s.avis[2026].base = 0.09; })), /hors de la fenêtre/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal[2026].immobilisation = 0.06; })), /immobilisation/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal.annees = [2024, 2025]; })), /pas 2026/);
  assert.equal(essai("tal", TAL, src("tal", (s) => { s.tal = null; })).rapport.resultat, "erreur");
});
t("TAL 2027 : la page du TAL donne 2026 et 2027 : mise à jour acceptée, nouvelle période en tête ; 2026 reste", () => {
  const s27 = (b) => src("tal", (s) => { s.tal = { debut: 2026, annees: [2026, 2027], 2026: { base: 0.031, services: 0.067, immobilisation: 0.05 }, 2027: { base: b, services: 0.07, immobilisation: 0.05 } }; s.avis = null; });
  const r = essai("tal", TAL, s27(0.034), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.deepEqual(r.candidat.periodes.map((x) => [x.annee, x.base, x.debut, x.fin]), [[2027, 0.034, "2027-04-02", "2028-04-01"], [2026, 0.031, "2026-04-02", "2027-04-01"]]);
  assert.ok(r.rapport.nonRecoupes.some((x) => /avis de janvier 2027/.test(x)));
  verifierQuebec({ ...AUTRES, tal: Tal.ecrire(r.candidat), rqap: Rqap.ecrire(RQAP), ae: Ae.ecrire(AE), enfants: En.ecrire(ENF), maison: Mai.ecrire(MAI) }); assert.deepEqual(new Function(`${Tal.ecrire(r.candidat)};return TAL;`)(), r.candidat);
  refuse(essai("tal", TAL, s27(0.12), 2027, "2027-01-05"), /hors de la fenêtre/);
  refuse(essai("tal", TAL, src("tal", (s) => { s.tal = { debut: 2026, annees: [2026, 2027], 2026: { base: 0.03, services: 0.067, immobilisation: 0.05 }, 2027: { base: 0.034, services: 0.07, immobilisation: 0.05 } }; s.avis = null; }), 2027, "2027-01-05"), /colonne de 2026/);
});

// --- RQAP ---
t("RQAP : une cotisation maximale, le revenu maximal, un taux, une semaine ou un pourcentage de prestation modifiés : refus", () => {
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.taux.salarie.max[1] = 450; })), /cotisation maximale salarie 450 \$ ≠ taux/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.maximum[2026] = 104000; })), /cotisation maximale|revenu maximal/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.taux.salarie.taux[1] = 0.0044; s.taux.salarie.max[1] = 453.2; })), /colonne de 2025|table d'impôt|table actuelle/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.regimes.base.maternite = [17, 0.7]; })), /prestations « maternite » du régime base/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.regimes.particulier.parentalesA = [25, 0.7]; })), /parentalesA/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.taux.annees = [2024, 2025]; })), /pas 2026/);
  refuse(essai("rqap", RQAP, src("rqap", (s) => { s.regimes = null; })), /tableau des régimes/);
  assert.equal(essai("rqap", RQAP, src("rqap", (s) => { s.taux = null; })).rapport.resultat, "erreur");
});
t("RQAP 2027 : taux et maximum plausibles (cotisations maximales = taux × maximum) : mise à jour acceptée ; 40 % de plus : refus", () => {
  const s27 = (f, mie = 106000) => src("rqap", (s) => { const r = (x) => Math.round(x * 100) / 100, tx = (k) => Math.round(RQAP.cotisation[k] * f * 1e5) / 1e5; s.taux = { annees: [2026, 2027], salarie: { taux: [0.0043, tx("salarie")], max: [442.9, r(tx("salarie") * mie)] }, employeur: { taux: [0.00602, tx("employeur")], max: [620.06, r(tx("employeur") * mie)] }, autonome: { taux: [0.00764, tx("autonome")], max: [786.92, r(tx("autonome") * mie)] } }; s.maximum = { 2026: 103000, 2027: mie }; });
  const r = essai("rqap", RQAP, s27(1), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.equal(r.candidat.maximum, 106000); assert.equal(r.candidat.annee, 2027); assert.ok(r.rapport.nonRecoupes.some((x) => /table d'impôt de 2026/.test(x)));
  assert.deepEqual(new Function(`${Rqap.ecrire(r.candidat)};return RQAP;`)(), r.candidat); verifierQuebec({ ...AUTRES, tal: Tal.ecrire(TAL), rqap: Rqap.ecrire(r.candidat), ae: Ae.ecrire(AE), enfants: En.ecrire(ENF), maison: Mai.ecrire(MAI) });
  refuse(essai("rqap", RQAP, s27(1.4), 2027, "2027-01-05"), /hors de ±30 %/); refuse(essai("rqap", RQAP, s27(1, 130000), 2027, "2027-01-05"), /revenu maximal assurable 103000 → 130000/);
});

// --- Assurance-emploi ---
t("AE : prestation maximale incohérente, maximum assurable en désaccord avec l'ARC, taux changé, page d'une autre année : refus", () => {
  refuse(essai("ae", AE, src("ae", (s) => { s.montant.maximumHebdo = 740; })), /prestation maximale 740 \$ ≠/);
  refuse(essai("ae", AE, src("ae", (s) => { s.arc.fed.mie = 70000; })), /maximum assurable 68900 \$ \(Service Canada\) ≠ 70000/);
  refuse(essai("ae", AE, src("ae", (s) => { s.montant.taux = 0.6; s.montant.maximumHebdo = 795; })), /taux de prestation/);
  refuse(essai("ae", AE, src("ae", (s) => { s.montant.annee = 2025; })), /depuis janvier 2025, pas 2026/);
  refuse(essai("ae", AE, src("ae", (s) => { s.arc = { fed: null, qc: null }; })), /taux et maximums d'AE de l'ARC/);
  assert.equal(essai("ae", AE, src("ae", (s) => { s.montant = null; })).rapport.resultat, "erreur");
});
t("AE 2027 : maximum assurable de 70 800 $, prestation de 749 $ : mise à jour acceptée ; hausse de 12 % : refus", () => {
  const s27 = (mie) => src("ae", (s) => { s.montant = { taux: 0.55, annee: 2027, maximumAssurable: mie, maximumHebdo: Math.round((mie * 0.55) / 52) }; s.arc = { fed: { mie, taux: 0.0164 }, qc: { mie, taux: 0.013 } }; });
  const r = essai("ae", AE, s27(70800), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.equal(r.candidat.maximumHebdo, 749); assert.deepEqual(new Function(`${Ae.ecrire(r.candidat)};return AE;`)(), r.candidat);
  refuse(essai("ae", AE, s27(77200), 2027, "2027-01-05"), /attendu 0 à 8 %/);
});

// --- Allocations pour enfants ---
t("Allocations : un montant ou un taux de l'ACE, la réduction fixe, un montant de l'Allocation famille, la période : refus", () => {
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.ace.moins6 = 8200; })), /pas la table actuelle/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.ace.fixe2[1] = 6100; })), /réduction fixe de 6100 \$/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.ace.taux1[2] = 0.18; })), /taux de réduction de l'ACE|réduction fixe/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.cffp.maximum = 3100; })), /« maximum » 3068 \$ \(Retraite Québec\) ≠ 3100 \$ \(CFFP\)/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.retraite.handicapAnnuel = 3000; })), /enfant handicapé/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.cffp.taux = 0.05; })), /taux de réduction de l'Allocation famille/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.ace.periode = "juillet 2025 à juin 2026"; })), /pas « juillet 2026 à juin 2027 »/);
  refuse(essai("enfants", ENF, src("enfants", (s) => { s.retraite.annee = 2025; })), /Retraite Québec donne les montants de 2025/);
  assert.equal(essai("enfants", ENF, src("enfants", (s) => { s.ace = null; })).rapport.resultat, "erreur");
});
t("Allocations juillet 2027 : tout indexé de 2 % : mise à jour acceptée ; maximum indexé de 8 % : refus ; des montants qui ne suivent pas l'indexation officielle : refus", () => {
  const s27 = (f, f2 = f) => src("enfants", (s) => {
    const a = ENF.ace, g = (x) => Math.round(x * f);
    s.ace = { periode: "juillet 2027 à juin 2028", anneeBase: 2026, moins6: g(a.moins6), de6a17: g(a.de6a17), seuils: a.seuils.map(g), taux1: a.taux1, taux2: a.taux2, fixe2: a.taux1.map((x) => Math.round(x * (g(a.seuils[1]) - g(a.seuils[0])))) };
    const idx = Math.round((f2 - 1) * 1e4) / 100, h = (x) => Math.round(x * f2);
    s.retraite = { annee: 2027, indexation: idx, maximum: h(ENF.af.maximum), monoMaximum: h(ENF.af.monoMaximum), minimum: h(ENF.af.minimum), monoMinimum: h(ENF.af.monoMinimum), scolaire: h(ENF.af.scolaire), handicapAnnuel: 12 * h(ENF.af.handicapMensuel) };
    s.cffp = { periode: "juillet 2027 à juin 2028", anneeBase: 2026, maximum: s.retraite.maximum, minimum: s.retraite.minimum, monoMaximum: s.retraite.monoMaximum, monoMinimum: s.retraite.monoMinimum, seuilCouple: Math.round(ENF.af.seuilCouple * f2), seuilMono: Math.round(ENF.af.seuilMono * f2), taux: ENF.af.taux, scolaire: s.retraite.scolaire, handicapMensuel: h(ENF.af.handicapMensuel) };
  });
  const r = essai("enfants", ENF, s27(1.02), 2027, "2027-07-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.equal(r.candidat.periode, "juillet 2027 à juin 2028"); assert.equal(r.candidat.anneeBase, 2026);
  assert.deepEqual(new Function(`${En.ecrire(r.candidat)};return ENFANTS;`)(), r.candidat); verifierQuebec({ ...AUTRES, tal: Tal.ecrire(TAL), rqap: Rqap.ecrire(RQAP), ae: Ae.ecrire(AE), enfants: En.ecrire(r.candidat), maison: Mai.ecrire(MAI) });
  refuse(essai("enfants", ENF, s27(1.08), 2027, "2027-07-05"), /hors de la fenêtre|attendu 0 à 6 %/);
  const idxMal = s27(1.02, 1.0066); idxMal.retraite.indexation = 2; refuse(essai("enfants", ENF, idxMal, 2027, "2027-07-05"), /indexé de 2 % on attend/);
  assert.equal(En.anneeDefaut("2027-01-05"), 2026, "avant juillet, la période en cours est celle de l'année précédente"); assert.equal(En.anneeDefaut("2027-07-05"), 2027); assert.equal(En.anneeDe(ENF), 2026);
});

// --- Maison neuve ---
t("Maison neuve : une règle qui change (maximum, seuils, TVQ), un exemple qui ne colle plus, une page illisible : refus ou erreur", () => {
  refuse(essai("maison", MAI, src("maison", (s) => { s.premiere.maximum = 60000; })), /TPS, première habitation/);
  refuse(essai("maison", MAI, src("maison", (s) => { s.premiere.nulA = 2000000; })), /TPS, première habitation|exemple de l'ARC/);
  refuse(essai("maison", MAI, src("maison", (s) => { s.premiere.exemple = [1250000, 30000]; })), /exemple de l'ARC/);
  refuse(essai("maison", MAI, src("maison", (s) => { s.habitationsNeuves.nulA = 500000; })), /habitations neuves/);
  refuse(essai("maison", MAI, src("maison", (s) => { s.tvq.maximum = 10000; })), /TVQ/);
  refuse(essai("maison", MAI, src("maison", (s) => { s.tvq = null; })), /fiche du remboursement de la TVQ/);
  assert.equal(essai("maison", MAI, src("maison", (s) => { s.premiere = null; })).rapport.resultat, "erreur");
  assert.equal(essai("maison", MAI, src("maison"), 2027, "2027-01-05").rapport.resultat, "inchange", "aucune règle ne change : rien à écrire, même une autre année");
});

// --- Réseau : lecture par un lecteur injecté (aucun accès Internet ici) ---
await (async () => {
  const sert = { "pourcentages-applicables-aux-criteres": "tal-pourcentages.txt", "pourcentages-applicables-2026": "tal-avis-2026.txt", "taux-cotisations": "rqap-taux.txt", "revenu-maximal-assurable": "rqap-maximum.txt", "choix-regime": "rqap-recapitulatif.txt", "assurance-emploi-reguliere/montant-prestation": "ae-montant.txt", "ei-premium-rates-maximums": "cra-ae-taux.html", "allocation-canadienne-enfants/combien-recevoir": "ace-combien.txt", "montants-prestations-et-donnees-base": "rq-allocation-famille.txt", "guide-mesures-fiscales/allocation-famille": "af-cffp.txt", "quel-remboursement": "maison-tps-premiere.txt", "remboursement-habitations-neuves": "maison-tps-habitations-neuves.txt", "fiche-310303": "maison-qst.txt" };
  const lecteur = async (url) => { const k = Object.keys(sert).find((x) => url.includes(x)); if (!k) throw new Error(`${url} : HTTP 403`); return readFileSync(join(F, sert[k]), "utf8"); };
  for (const [M, P, table] of [[Tal, TAL, "tal"], [Rqap, RQAP, "rqap"], [Ae, AE, "ae"], [En, ENF, "enfants"], [Mai, MAI, "maison"]]) {
    const s = await M.charger(2026, lecteur); assert.deepEqual(s.erreurs, [], table + " " + JSON.stringify(s.erreurs)); assert.equal(traiter(table, { precedent: P, sources: s, annee: 2026, jour, acceptes: [] }).rapport.resultat, "inchange", table);
  }
  const mort = async (url) => { throw new Error(`${url} : HTTP 403`); };
  for (const [M, P, table] of [[Tal, TAL, "tal"], [Rqap, RQAP, "rqap"], [Ae, AE, "ae"], [En, ENF, "enfants"], [Mai, MAI, "maison"]]) { const s = await M.charger(2026, mort); assert.ok(s.erreurs.length >= 2, table); assert.equal(traiter(table, { precedent: P, sources: s, annee: 2026, jour, acceptes: [] }).rapport.resultat, "erreur", table + " : des sources illisibles ne passent jamais"); }
  n++; console.log("ok  lecture par le réseau : chaque source nommée, et des sources illisibles donnent « erreur », jamais une mise à jour");
})();
console.log(`\n${n} contrôles passés`);
