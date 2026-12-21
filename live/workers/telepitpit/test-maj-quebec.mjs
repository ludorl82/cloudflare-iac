// Tests de la mise à jour annuelle des tables du Québec (taxe de bienvenue, CELI, frais de garde) :
// `node live/workers/telepitpit/test-maj-quebec.mjs`. Tout est hors ligne : les analyseurs lisent des copies réelles des pages
// officielles de novembre 2026 (maj/fixtures/), et les contrôles sont exercés par des falsifications (un seul chiffre change)
// et par des scénarios plausibles pour l'année suivante.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as B from "./maj/bienvenue.mjs";
import * as C from "./maj/celi.mjs";
import * as G from "./maj/garde.mjs";
import { autreDepuisDossier, traiter } from "./maj/maj.mjs";
import { verifierQuebec } from "./test-tables-quebec.mjs";

// maj/fixtures/ (des copies de documents officiels) n'est pas dans le dépôt public : sans ce dossier le test est
// sauté, et il roule au complet dans cloudflare-iac-private, où le dossier est posé sur l'arbre avant les tests.
import { existsSync as _fixturesLa } from "node:fs";
if (!_fixturesLa(join(dirname(fileURLToPath(import.meta.url)), "maj/fixtures"))) {
  console.log("test-maj-quebec.mjs : maj/fixtures absent (dépôt public), test sauté");
  process.exit(0);
}

const d = dirname(fileURLToPath(import.meta.url)), F = join(d, "maj/fixtures"), lire = (f) => readFileSync(join(d, f), "utf8");
// Les « tables actuelles » de ces tests sont des copies figées de celles de novembre 2026 (fixtures/*-tables-2026.js) : quand la mise à jour
// annuelle réécrit les vraies tables, ces tests continuent de comparer les pages de 2026 aux tables de 2026.
const tbl = (f, c) => new Function(`${lire("maj/fixtures/" + f)};return ${c};`)();
const BIENV = tbl("bienvenue-tables-2026.js", "BIENVENUE"), CELI = tbl("celi-tables-2026.js", "CELI"), GARDE = tbl("garde-tables-2026.js", "GARDE");
const VIVANT = (f, c) => new Function(`${lire(f)};return ${c};`)();
const clone = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };
const jour = "2026-11-12";
const essai = (table, precedent, sources, annee = 2026, j = jour) => traiter(table, { precedent, sources, annee, jour: j, acceptes: [] });
const refuse = (r, motif) => { assert.equal(r.rapport.resultat, "refuse", JSON.stringify(r.rapport.raisons)); assert.ok(r.rapport.raisons.some((x) => motif.test(x)), `raison attendue ${motif} : ${JSON.stringify(r.rapport.raisons)}`); };
const src = (table, f = () => {}) => { const s = autreDepuisDossier(table, F); f(s); return s; };
const verifier = (b, c, g) => verifierQuebec({ bienvenue: b, celi: c, garde: g, calculs: lire("calculs.js") });

// --- Analyseurs : les vraies pages de novembre 2026 ---
t("Québec.ca : seuils de base de l'exercice 2026 ; avis de juillet : indexation de 2,4173 % pour 2027 ; annonce du crédit", () => {
  assert.deepEqual(B.parseQuebec(lire("maj/fixtures/bienvenue-quebec-mutations.txt")), { exercice: 2026, seuils: [62900, 315000] });
  assert.deepEqual(B.parseIndexation(lire("maj/fixtures/bienvenue-indexation-2027.txt")), { exercice: 2027, taux: 2.4173, avant: [62900, 315000], apres: [64400, 322600] });
  assert.deepEqual(B.parseCredit(lire("maj/fixtures/bienvenue-credit-premiere.txt")), { exoneration: 5000, taux: 0.25, plafondTranche: 3500, maximum: 5875, depuis: "2026-01-01" });
  assert.equal(B.parseQuebec("rien"), null);
});
t("Ville de Montréal : la grille de 2026, pas celle de 2025 qui la suit dans la page", () => {
  const m = B.parseMontreal(lire("maj/fixtures/bienvenue-montreal.txt"));
  assert.equal(m.annee, 2026); assert.deepEqual(m.tranches, BIENV.annees[2026].montreal); assert.equal(B.parseMontreal("À Montréal, les seuils applicables à partir du 1 er janvier 2026 sont les suivants : Tranche de la base d'imposition 2026 Taux Jusqu'à 10 $ 0,5 % 20 $ à 30 $ 1 % À partir de 30 $ 2 % Exemple de calcul pour 2026"), null, "tranches qui ne se suivent pas");
});
t("ARC : tableau des plafonds du CELI depuis 2009, plafond de l'année, règles du CELIAPP", () => {
  assert.deepEqual(C.parseAvant(lire("maj/fixtures/celi-avant.txt")).plafonds, CELI.plafonds);
  assert.deepEqual(C.parseCalculer(lire("maj/fixtures/celi-calculer.txt")), { annee: 2026, plafond: 7000 });
  assert.deepEqual(C.parseCeliapp(lire("maj/fixtures/celiapp-cotiser.txt")), { annuel: 8000, report: 8000, vie: 40000 });
  assert.equal(C.parseAvant("Plafond de cotisation au CELI Années Plafond de cotisation 2026 7 000 $"), null, "moins de dix années : illisible");
});
t("CFFP : barème 2025 et 2026 côte à côte (avec la coquille 112 290 $ de la source), plafonds, âge ; Québec.ca : CPE 9,65 $ ; Retraite Québec : 2,05 %", () => {
  const x = G.parseCffp(lire("maj/fixtures/garde-cffp-extrait.html"));
  assert.deepEqual(x.annees, [2025, 2026]); assert.deepEqual(x[2026].paliers, GARDE.paliers); assert.equal(x[2026].tauxMin, 0.67); assert.deepEqual(x[2026].plafonds, GARDE.plafonds); assert.deepEqual(x[2025].plafonds, { moins7: 12275, autre: 6180, handicap: 16800 });
  assert.equal(x.ageMax, 14); assert.equal(x.avertissements.length, 1); assert.match(x.avertissements[0], /coquille probable.*112290.*122290/);
  assert.deepEqual(G.parseCpe(lire("maj/fixtures/garde-cpe-tarifs.txt")), { annee: 2026, tarif: 9.65 });
  assert.deepEqual(G.parseIndexation(lire("maj/fixtures/rq-allocation-famille.txt")), { annee: 2026, taux: 2.05 });
  assert.equal(G.parseCffp("<table><tr><td>x</td></tr></table>"), null);
});

// --- Régression : les documents de 2026 redonnent EXACTEMENT les tables en place ---
t("2026 : les sources officielles redonnent les trois tables actuelles (résultat « inchangé », aucun refus)", () => {
  for (const [table, P] of [["bienvenue", BIENV], ["celi", CELI], ["garde", GARDE]]) { const r = essai(table, P, src(table)).rapport; assert.equal(r.resultat, "inchange", table + " " + JSON.stringify(r.raisons)); assert.ok(r.recoupes.length >= 3, table); assert.ok(r.nonRecoupes.length >= 1, table + " : ce qui n'est pas recoupé est dit"); }
  assert.ok(essai("garde", GARDE, src("garde")).rapport.nonRecoupes.some((x) => /Revenu Québec refuse les robots/.test(x)));
  assert.equal(essai("garde", GARDE, src("garde")).rapport.avertissements.length, 1, "la coquille de la source est signalée, pas cachée");
});
t("le générateur est fidèle : écrire la table actuelle redonne le fichier tel quel ; les propriétés valent pour les fichiers écrits", () => {
  assert.equal(B.ecrire(VIVANT("bienvenue-tables.js", "BIENVENUE")), lire("bienvenue-tables.js")); assert.equal(C.ecrire(VIVANT("celi-tables.js", "CELI")), lire("celi-tables.js")); assert.equal(G.ecrire(VIVANT("garde-tables.js", "GARDE")), lire("garde-tables.js"));
  assert.equal(B.ecrire(BIENV), lire("maj/fixtures/bienvenue-tables-2026.js")); verifier(B.ecrire(BIENV), C.ecrire(CELI), G.ecrire(GARDE));
});

// --- Taxe de bienvenue : falsifications ---
t("bienvenue : un seuil de Québec.ca change d'un dollar, ou celui de Montréal : refus", () => {
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.quebec.seuils[1] += 1; })), /seuils de Montréal/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.montreal.tranches[0][0] += 100; })), /seuils de Montréal/);
});
t("bienvenue : un taux de Montréal modifié, une tranche en moins, une page d'une autre année : refus ; Montréal pas encore à jour : avertissement", () => {
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.montreal.tranches[4][1] = 0.03; })), /taux de Montréal a changé|taux de la grille/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.montreal.tranches.splice(5, 1); })), /nombre de tranches/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.quebec.exercice = 2025; })), /exercice 2025, pas 2026/);
  const r = essai("bienvenue", BIENV, src("bienvenue", (s) => { s.montreal.annee = 2025; }));
  assert.equal(r.rapport.resultat, "inchange", JSON.stringify(r.rapport.raisons)); assert.ok(r.rapport.avertissements.some((x) => /celle de 2026 n'est pas encore parue/.test(x)));
});
t("bienvenue : l'avis d'indexation incohérent (mauvais départ, mauvais taux, mauvais seuils) ou le crédit changé : refus", () => {
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.indexation.avant = [62000, 315000]; })), /part de 62000/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.indexation.taux = 3.1; })), /ne sont pas ceux de l'indexation de 3.1 %/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.indexation.apres = [64500, 322600]; })), /ne sont pas ceux de l'indexation|n'est pas celle de l'avis|ne sont pas ceux de l'avis/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.credit.maximum = 6000; })), /crédit d'impôt pour l'accès à la propriété/);
});
t("bienvenue : source illisible ou absente : refus ou erreur, jamais de passage en force", () => {
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.montreal = null; })), /grille de la Ville de Montréal/);
  refuse(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.credit = null; })), /crédit d'impôt/);
  assert.equal(essai("bienvenue", BIENV, src("bienvenue", (s) => { s.quebec = null; })).rapport.resultat, "erreur");
});
// Scénarios : 2027 (Québec.ca à jour, Montréal pas encore), puis 2028 indexé de 2 %
const s2027 = (f = () => {}) => src("bienvenue", (s) => { s.quebec = { exercice: 2027, seuils: [64400, 322600] }; s.montreal = { annee: 2026, tranches: BIENV.annees[2026].montreal }; f(s); });
t("bienvenue 2027 : Québec.ca = l'avis d'indexation de juillet ; Montréal pas encore publiée : mise à jour acceptée, table cohérente, 2026 gardé", () => {
  const r = essai("bienvenue", BIENV, s2027(), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons));
  const T = r.candidat; assert.equal(T.exercice, 2027); assert.deepEqual(Object.keys(T.annees), ["2026", "2027"]); assert.deepEqual(T.annees[2027].seuils, [64400, 322600]); assert.equal(T.annees[2027].montreal, undefined, "pas de grille de Montréal inventée"); assert.ok(r.rapport.recoupes.some((x) => /= ceux de l'avis d'indexation de 2027/.test(x)));
  verifier(B.ecrire(T), C.ecrire(CELI), G.ecrire(GARDE)); const lu = new Function(`${B.ecrire(T)};return BIENVENUE;`)(); assert.deepEqual(lu, T, "le fichier écrit se relit à l'identique");
});
t("bienvenue 2027 : Québec.ca contredit l'avis d'indexation (un seuil de 100 $ de trop) : refus", () => { refuse(essai("bienvenue", BIENV, s2027((s) => { s.quebec.seuils[1] += 100; }), 2027, "2027-01-05"), /seuils de Québec.ca .* ≠ avis d'indexation/); });
t("bienvenue 2028 : indexation de 2 % plausible, Montréal publiée : acceptée ; 12 % : refus", () => {
  const T27 = essai("bienvenue", BIENV, s2027(), 2027, "2027-01-05").candidat, idx = (x, f) => Math.round((x * f) / 100) * 100;
  const s28 = (f) => ({ quebec: { exercice: 2028, seuils: [idx(64400, f), idx(322600, f)] }, montreal: { annee: 2028, tranches: [[idx(64400, f), 0.005], [idx(322600, f), 0.01], [idx(552300, f), 0.015], [idx(1104700, f), 0.02], [idx(2136500, f), 0.025], [idx(3113000, f), 0.035], [null, 0.04]] }, indexation: null, credit: clone(BIENV.credit), erreurs: [] });
  const r = essai("bienvenue", T27, s28(1.02), 2028, "2028-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.deepEqual(Object.keys(r.candidat.annees), ["2027", "2028"], "2026 sorti de la table, 2027 gardé"); assert.ok(r.candidat.annees[2028].montreal);
  refuse(essai("bienvenue", T27, s28(1.12), 2028, "2028-01-05"), /indexation de .* %, attendu 0 à 6 %/);
});

// --- CELI : falsifications ---
t("celi : un plafond passé réécrit, deux pages en désaccord, année absente, plafond non arrondi, règle du CELIAPP changée : refus", () => {
  refuse(essai("celi", CELI, src("celi", (s) => { s.avant.plafonds[2019] = 6500; })), /plafond passé de 2019/);
  refuse(essai("celi", CELI, src("celi", (s) => { s.calculer.plafond = 7500; })), /plafond de 2026 7000 \$ \(tableau\) ≠ 7500/);
  refuse(essai("celi", CELI, src("celi", (s) => { s.calculer.annee = 2025; })), /page « calculer vos droits » est pour 2025/);
  refuse(essai("celi", CELI, src("celi", (s) => { delete s.avant.plafonds[2026]; })), /pas encore le plafond de 2026|sans trou/);
  refuse(essai("celi", CELI, src("celi", (s) => { s.avant.plafonds[2026] = 7100; s.calculer.plafond = 7100; })), /500 \$ près/);
  refuse(essai("celi", CELI, src("celi", (s) => { s.celiapp.vie = 50000; })), /règle du CELIAPP « vie »/);
  refuse(essai("celi", CELI, src("celi", (s) => { s.celiapp = null; })), /page du CELIAPP/);
  assert.equal(essai("celi", CELI, src("celi", (s) => { s.avant = null; })).rapport.resultat, "erreur");
});
t("celi 2027 : plafond de 7 000 $ → 7 500 $ confirmé par les deux pages : mise à jour acceptée ; hausse de 2 500 $ : refus", () => {
  const s27 = (p) => src("celi", (s) => { s.avant.plafonds[2027] = p; s.calculer = { annee: 2027, plafond: p }; });
  const r = essai("celi", CELI, s27(7500), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.equal(r.candidat.plafonds[2027], 7500); assert.equal(r.candidat.annee, 2027); assert.ok(r.rapport.diff.some((x) => /plafonds.2027.*7500/.test(x)));
  verifier(B.ecrire(BIENV), C.ecrire(r.candidat), G.ecrire(GARDE)); assert.deepEqual(new Function(`${C.ecrire(r.candidat)};return CELI;`)(), r.candidat);
  refuse(essai("celi", CELI, s27(10000), 2027, "2027-01-05"), /hausse de 0 à 1 000/);
  refuse(essai("celi", CELI, s27(6500), 2027, "2027-01-05"), /hausse de 0 à 1 000|plus bas/);
});

// --- Frais de garde : falsifications ---
t("garde : un taux, un seuil (de 10 $), un plafond ou le tarif du CPE changent : refus", () => {
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp[2026].paliers[2][1] = 0.76; s.cffp[2026].paliers[3][1] = 0.75; })), /taux/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp[2026].paliers[0][0] += 10; })), /palier 1 .* indexé de 2.05 %/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp[2026].plafonds.moins7 += 50; })), /plafond « moins7 »/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp[2026].plafonds.autre = 6000; })), /plafond « autre »/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cpe.tarif = 11; })), /contribution réduite 9.65 \$ → 11 \$ en cours d.année/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cpe.annee = 2025; })), /Québec.ca donne le tarif de 2025/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp.ageMax = 16; })), /âge limite/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp[2025].paliers[0][0] = 24000; })), /colonne de 2025 .* n'est pas la table actuelle|palier 1/);
});
t("garde : guide pas encore à jour, source illisible : refus ou erreur ; l'indexation officielle d'une autre année : bornes seulement", () => {
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cffp.annees = [2024, 2025]; })), /pas 2026/);
  refuse(essai("garde", GARDE, src("garde", (s) => { s.cpe = null; })), /tarifs des services de garde/);
  assert.equal(essai("garde", GARDE, src("garde", (s) => { s.cffp = null; })).rapport.resultat, "erreur");
  const r = essai("garde", GARDE, src("garde", (s) => { s.indexation = null; })); assert.equal(r.rapport.resultat, "inchange"); assert.ok(r.rapport.nonRecoupes.some((x) => /seulement bornés à 0 à 6 %/.test(x)));
});
t("garde 2027 : seuils et plafonds indexés de 2 % (arrondis au 5 $), CPE à 10,60 $ : mise à jour acceptée ; indexation de 12 % : refus", () => {
  const r5 = (x, f) => Math.round((x * f) / 5) * 5;
  const s27 = (f, tarif = 10.6) => src("garde", (s) => {
    const a = clone(GARDE), b = { paliers: a.paliers.map(([l, r]) => [r5(l, f), r]), tauxMin: a.tauxMin, plafonds: Object.fromEntries(Object.entries(a.plafonds).map(([k, v]) => [k, r5(v, f)])) };
    s.cffp = { annees: [2026, 2027], 2026: { paliers: a.paliers, tauxMin: a.tauxMin, plafonds: a.plafonds }, 2027: b, ageMax: 14, avertissements: [] }; s.cpe = { annee: 2027, tarif }; s.indexation = { annee: 2027, taux: Math.round((f - 1) * 1e4) / 100 };
  });
  const r = essai("garde", GARDE, s27(1.02), 2027, "2027-01-05"); assert.equal(r.rapport.resultat, "maj", JSON.stringify(r.rapport.raisons)); assert.equal(r.candidat.cpe.tarifJour, 10.6); assert.equal(r.candidat.paliers[0][0], r5(25305, 1.02));
  verifier(B.ecrire(BIENV), C.ecrire(CELI), G.ecrire(r.candidat)); assert.deepEqual(new Function(`${G.ecrire(r.candidat)};return GARDE;`)(), r.candidat);
  refuse(essai("garde", GARDE, s27(1.12), 2027, "2027-01-05"), /taux d'indexation officiel de 12 % hors de la fenêtre/);
  { const s = s27(1.12); s.indexation.taux = 2; refuse(essai("garde", GARDE, s, 2027, "2027-01-05"), /palier 1 .* indexé de 2 %/); }
  refuse(essai("garde", GARDE, s27(1.02, 14), 2027, "2027-01-05"), /attendu 0 à 12 %/);
});

// --- Réseau : lecture par un lecteur injecté (aucun accès Internet ici) ---
await (async () => {
  const sert = { "droits-mutations-immobilieres": "bienvenue-quebec-mutations.txt", "comment-sont-calcules": "bienvenue-montreal.txt", "exercice-2027-72131": "bienvenue-indexation-2027.txt", "premiere-habitation-69812": "bienvenue-credit-premiere.txt", "avant.html": "celi-avant.txt", "calculer-droits.html": "celi-calculer.txt", "cotiser-un-celiapp": "celiapp-cotiser.txt", "guide-mesures-fiscales": "garde-cffp-extrait.html", "garderies-et-services-de-garde/tarifs": "garde-cpe-tarifs.txt", "montants-prestations-et-donnees-base": "rq-allocation-famille.txt" };
  const lecteur = async (url) => { const k = Object.keys(sert).find((x) => url.includes(x)); if (!k) throw new Error(`${url} : HTTP 403`); return readFileSync(join(F, sert[k]), "utf8"); };
  for (const [M, P, table] of [[B, BIENV, "bienvenue"], [C, CELI, "celi"], [G, GARDE, "garde"]]) {
    const s = await M.charger(2026, lecteur); assert.deepEqual(s.erreurs, [], table); assert.equal(traiter(table, { precedent: P, sources: s, annee: 2026, jour, acceptes: [] }).rapport.resultat, "inchange", table);
  }
  const mort = async (url) => { throw new Error(`${url} : HTTP 403`); };
  for (const [M, P, table] of [[B, BIENV, "bienvenue"], [C, CELI, "celi"], [G, GARDE, "garde"]]) { const s = await M.charger(2026, mort); assert.ok(s.erreurs.length >= 2, table); assert.equal(traiter(table, { precedent: P, sources: s, annee: 2026, jour, acceptes: [] }).rapport.resultat, "erreur", table + " : des sources illisibles ne passent jamais"); }
  assert.match(B.urls().credit, /69812$/); assert.match(C.urls().avant, /cotiser\/avant\.html$/); assert.match(G.urls().retraite, /retraitequebec/);
  n++; console.log("ok  lecture par le réseau : chaque source nommée, et des sources illisibles donnent « erreur », jamais une mise à jour");
})();
console.log(`\n${n} contrôles passés`);
