// Tests de la mise à jour annuelle des tables (maj/) : `node live/workers/telepitpit/test-maj.mjs`. Tout est hors ligne :
// les analyseurs lisent des copies réelles des documents officiels de 2026 (maj/fixtures/), et les contrôles sont
// exercés par des falsifications (un seul chiffre change) et par un scénario 2027 plausible.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as I from "./maj/impots.mjs";
import * as E from "./maj/electricite.mjs";
import { electriciteDepuisDossier, impotsDepuisDossier, traiter } from "./maj/maj.mjs";
import { verifierTables } from "./test-tables.mjs";

// maj/fixtures/ (des copies de documents officiels) n'est pas dans le dépôt public : sans ce dossier le test est
// sauté, et il roule au complet dans cloudflare-iac-private, où le dossier est posé sur l'arbre avant les tests.
import { existsSync as _fixturesLa } from "node:fs";
if (!_fixturesLa(join(dirname(fileURLToPath(import.meta.url)), "maj/fixtures"))) {
  console.log("test-maj.mjs : maj/fixtures absent (dépôt public), test sauté");
  process.exit(0);
}

const d = dirname(fileURLToPath(import.meta.url)), F = join(d, "maj/fixtures"), lire = (f) => readFileSync(join(d, f), "utf8");
const IMPOTS = new Function(`${lire("impots-tables.js")};return IMPOTS;`)();
const TARIF_D = new Function(`${lire("tarif-electricite.js")};return TARIF_D;`)();
const acceptes = JSON.parse(lire("maj/ecarts-acceptes.json"));
const clone = (x) => JSON.parse(JSON.stringify(x));
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };
const jour = "2026-11-12";
const base = () => impotsDepuisDossier(F, 2026);
const essai = (sources, o = {}) => traiter("impots", { precedent: IMPOTS, sources, annee: 2026, jour, acceptes, ...o }).rapport;
const refuse = (rapport, motif) => { assert.equal(rapport.resultat, "refuse", JSON.stringify(rapport.raisons)); assert.ok(rapport.raisons.some((r) => motif.test(r)), `raison attendue ${motif} : ${JSON.stringify(rapport.raisons)}`); };

// --- Analyseurs : les vrais documents de 2026 ---
t("ARC, page des paliers : treize jeux de paliers lus, dont Manitoba tel que publié (47 564 $)", () => {
  const cra = I.parseCraPaliers(readFileSync(join(F, "cra-paliers-2026.html"), "utf8"), 2026);
  assert.equal(Object.keys(cra).length, 13); assert.deepEqual(cra.FED, IMPOTS.federal.brackets); assert.deepEqual(cra.MB[1], [47564, 0.1275]); assert.deepEqual(cra.ON, IMPOTS.provinces.ON.brackets);
  assert.deepEqual(I.parseCraPaliers(readFileSync(join(F, "cra-paliers-2026.html"), "utf8"), 2027), {}, "mauvaise année : rien");
});
t("ARC, T4127 : montants personnels, indexation et surtaxe de l'Ontario (lignes à rowspan)", () => {
  const x = I.parseT4127(readFileSync(join(F, "t4127-juillet-2026.html"), "utf8"));
  assert.equal(x.AB.bpa, 22769); assert.equal(x.NL.bpa, 15000); assert.equal(x.FED.indice, 0.02); assert.equal(x.MB.bpa, "BPAMB"); assert.deepEqual(x.ON.surtaxe, [[5818, 0.2], [7446, 0.36]]);
});
t("ARC, T4032 de janvier : paliers et montant personnel (NL 11 188 $, MB 47 000 $ / 100 000 $)", () => {
  const nl = I.parseT4032(readFileSync(join(F, "t4032-nl-janvier-2026.html"), "utf8"), 2026), mb = I.parseT4032(readFileSync(join(F, "t4032-mb-janvier-2026.html"), "utf8"), 2026);
  assert.equal(nl.bpa, 11188); assert.equal(nl.paliers.length, 8); assert.deepEqual(mb.paliers, [[0, 0.108], [47000, 0.1275], [100000, 0.174]]);
  assert.equal(I.parseT4032(readFileSync(join(F, "t4032-nl-janvier-2026.html"), "utf8"), 2027).bpa, null);
});
t("ARC, AE et RPC ; Finances Québec ; Hydro-Québec (grille et texte des tarifs)", () => {
  const ae = I.parseAe(readFileSync(join(F, "cra-ae-taux.html"), "utf8"), 2026); assert.deepEqual([ae.fed.mie, ae.fed.taux, ae.qc.mie, ae.qc.taux], [68900, 0.0163, 68900, 0.013]);
  const rpc = I.parseRpc(readFileSync(join(F, "cra-rpc-taux.html"), "utf8"), 2026); assert.deepEqual([rpc.ympe, rpc.exemption, rpc.taux], [74600, 3500, 0.0595]);
  const rpc27 = I.parseRpc(readFileSync(join(F, "cra-rpc-taux.html"), "utf8"), 2027); assert.deepEqual([rpc27.ympe, rpc27.taux], [76700, 0.0575], "l'ARC publie déjà 2027");
  const q = I.parseFinancesQc(readFileSync(join(F, "fq-regime-impot-2026.txt"), "utf8"), 2026); assert.deepEqual(q.seuils, [54345, 108680, 132245]); assert.equal(q.bpa, 18952); assert.equal(q.bpaAvant, 18571);
  assert.equal(I.parseFinancesQc(readFileSync(join(F, "fq-regime-impot-2026.txt"), "utf8"), 2028), null);
  const g = E.parseGrille(readFileSync(join(F, "hq-grille-2026.txt"), "utf8")), tf = E.parseTarifs(readFileSync(join(F, "hq-tarifs-2026-extrait.txt"), "utf8"));
  assert.deepEqual(g, { annee: 2026, avant: { frais: 46.154, t1: 6.905, t2: 10.652 }, apres: { frais: 46.154, t1: 7.065, t2: 11.142 } }); assert.deepEqual(tf, { annee: 2026, frais: 46.154, t1: 7.065, t2: 11.142 });
});

// --- Régression : les documents de 2026 redonnent EXACTEMENT les tables en place ---
t("impôt 2026 : les sources officielles redonnent les tables actuelles (résultat « inchangé », aucun refus)", () => {
  const r = essai(base()); assert.equal(r.resultat, "inchange", JSON.stringify(r.raisons)); assert.ok(r.recoupes.length >= 28); assert.ok(r.recoupes.some((x) => /NL : montant personnel de l'année complète/.test(x)));
  assert.ok(r.nonRecoupes.some((x) => /Revenu Québec refuse les robots/.test(x)), "les champs non recoupés sont dits");
});
t("électricité 2026 : la grille et le texte concordent avec la table actuelle (« inchangé »)", () => {
  const r = traiter("electricite", { precedent: TARIF_D, sources: electriciteDepuisDossier(F), annee: 2026, jour }).rapport; assert.equal(r.resultat, "inchange", JSON.stringify(r.raisons));
});
t("le générateur est fidèle : écrire la table actuelle redonne le fichier tel quel", () => {
  assert.equal(I.ecrireImpots(IMPOTS), lire("impots-tables.js")); assert.equal(E.ecrireElectricite(TARIF_D), lire("tarif-electricite.js"));
});
t("les propriétés des tables (test-tables) valent pour les tables écrites par le générateur", () => { verifierTables(I.ecrireImpots(IMPOTS), E.ecrireElectricite(TARIF_D), lire("calculs.js")); });

// --- Falsifications : un seul chiffre change, le contrôle doit refuser ---
const jeuMod = (f) => { const s = base(); f(s.jeu.parameters, s.jeu, s); return s; };
t("jeu pour la mauvaise année, ou non revérifié depuis longtemps, ou daté du futur : refus", () => {
  refuse(essai(jeuMod((p, j) => { j.taxYear = 2025; })), /pour 2025, pas 2026/);
  refuse(essai(jeuMod((p, j) => { j.verified = "2026-01-01"; })), /non revérifié depuis/);
  refuse(essai(jeuMod((p, j) => { j.verified = "2027-03-01"; })), /dans le futur/);
});
t("seuil d'un palier modifié d'un dollar (Ontario) : refus, écart avec l'ARC", () => { refuse(essai(jeuMod((p) => { p.provinces.ON.brackets[1].upTo += 1; })), /ON : paliers du jeu/); });
t("palier supprimé, taux modifié, province absente : refus", () => {
  refuse(essai(jeuMod((p) => { p.provinces.AB.brackets.splice(2, 1); })), /nombre de paliers/);
  refuse(essai(jeuMod((p) => { p.provinces.AB.brackets[0].rate = 0.09; })), /taux 0.08 → 0.09/);
  refuse(essai(jeuMod((p) => { delete p.provinces.SK; })), /inutilisable|province absente/);
});
t("montant personnel : +30 % (hors fenêtre) et écart avec le T4127 : refus", () => {
  refuse(essai(jeuMod((p) => { p.provinces.SK.bpa = 26500; })), /hors de la fenêtre|montant personnel/);
  refuse(essai(jeuMod((p) => { p.provinces.NB.bpa = 13700; })), /NB : montant personnel du jeu 13700 ≠ T4127 13664/);
});
t("AE, RPC, Québec : un chiffre qui diffère du document officiel : refus", () => {
  refuse(essai(jeuMod((p) => { p.ei.rate = 0.0165; })), /AE : jeu 0.0165/);
  refuse(essai(jeuMod((p) => { p.cpp.ympe = 74700; })), /RPC : jeu/);
  refuse(essai(jeuMod((p) => { p.provinces.QC.bpa = 19000; })), /QC : montant personnel du jeu 19000 ≠ Finances Québec 18952/);
  refuse(essai(jeuMod((p) => { p.provinces.QC.brackets[0].upTo = 54000; })), /QC : seuils du jeu/);
  refuse(essai(jeuMod((p) => { p.onSurtax[0].over = 5900; })), /ON : surtaxe du jeu/);
});
t("un document officiel illisible (mise en page changée) : refus, jamais de passage en force", () => {
  for (const [cle, motif] of [["cra", /paliers de l'ARC/], ["t4127", /T4127/], ["ae", /assurance-emploi/], ["rpc", /RPC/], ["financesQc", /Finances Québec/]]) { const s = base(); s.officiel[cle] = null; refuse(essai(s), motif); }
  assert.equal(essai({ erreurs: ["x"], officiel: {} }).resultat, "erreur");
});
t("écart connu entre sources : refusé tant qu'il n'est pas accepté explicitement, pour cette année seulement", () => {
  refuse(essai(base(), { acceptes: [] }), /MB : paliers du jeu/);
  refuse(essai(base(), { acceptes: [{ ...acceptes[0], annee: 2025 }] }), /MB : paliers du jeu/);
});

// --- Scénario 2027 : indexation plausible -> mise à jour ; excès -> refus ---
const idx = (x, f) => Math.round(x * f);
function scenario(f = 1.02, retouche = () => {}) {
  const s = base(), p = s.jeu.parameters; s.jeu.taxYear = 2027; s.jeu.verified = "2027-01-05";
  const bar = (br) => br.map((b) => ({ ...b, upTo: b.upTo == null ? null : idx(b.upTo, f) }));
  p.federal.brackets = bar(p.federal.brackets); p.federal.bpaMax = idx(p.federal.bpaMax, f); p.federal.bpaMin = idx(p.federal.bpaMin, f); p.federal.bpaPhaseStart = p.federal.brackets[3].upTo; p.federal.bpaPhaseEnd = p.federal.brackets[3].upTo + 0; p.federal.bpaPhaseEnd = p.federal.brackets[3].upTo;
  p.federal.bpaPhaseStart = p.federal.brackets[2].upTo; p.federal.bpaPhaseEnd = p.federal.brackets[3].upTo;
  for (const c of Object.keys(p.provinces)) { const pr = p.provinces[c]; pr.brackets = bar(pr.brackets); if (typeof pr.bpa === "number") pr.bpa = idx(pr.bpa, f); if (pr.bpaMirrorsFederal) pr.bpa = p.federal.bpaMax; }
  p.onSurtax = p.onSurtax.map((x) => ({ ...x, over: idx(x.over, f) }));
  p.cpp.ympe = 76700; p.cpp.baseRate = 0.0475; p.qpp.ympe = 76700; p.ei.mie = 70800; p.ei.rate = 0.0164; p.eiQC.mie = 70800; p.eiQC.rate = 0.0129; p.qpip.mie = 105000;
  // documents officiels de 2027, cohérents avec le jeu (comme ils le seront en janvier)
  const o = s.officiel; o.t4032 = {}; o.cra = {}; o.cra.FED = I.candidatDepuisJeu(s.jeu, IMPOTS, 2027, "2027-01-05").federal.brackets;
  const cand = I.candidatDepuisJeu(s.jeu, IMPOTS, 2027, "2027-01-05");
  for (const c of Object.keys(cand.provinces)) if (c !== "QC") o.cra[c] = cand.provinces[c].brackets;
  o.t4127 = { FED: { bpa: "BPAF", indice: f - 1 }, ON: { bpa: cand.provinces.ON.bpa, surtaxe: cand.provinces.ON.surtaxe } };
  for (const c of Object.keys(cand.provinces)) if (!["QC", "ON", "MB", "YT"].includes(c)) o.t4127[c] = { bpa: cand.provinces[c].bpa };
  o.ae = { fed: { mie: 70800, taux: 0.0164 }, qc: { mie: 70800, taux: 0.0129 } }; o.rpc = { ympe: 76700, exemption: 3500, taux: 0.0575 };
  o.financesQc = { seuils: cand.provinces.QC.brackets.slice(1).map((x) => x[0]), bpa: cand.provinces.QC.bpa, bpaAvant: IMPOTS.provinces.QC.bpa };
  retouche(s, p, o); return s;
}
const r27 = (s) => traiter("impots", { precedent: IMPOTS, sources: s, annee: 2027, jour: "2027-01-06", acceptes: [] });
t("2027 : indexation de 2 % confirmée par les documents officiels : mise à jour acceptée, nouvelle table cohérente", () => {
  const { rapport, candidat } = r27(scenario()); assert.equal(rapport.resultat, "maj", JSON.stringify(rapport.raisons)); assert.ok(rapport.diff.includes("annee : 2026 → 2027")); assert.ok(rapport.diff.length > 40);
  assert.equal(candidat.annee, 2027); assert.equal(candidat.cotisations.rpc.taux, 0.0575); assert.equal(candidat.cotisations.rpc.max1, 76700);
  assert.equal(candidat.provinces.MB.avertissement, undefined, "plus d'écart sur le Manitoba");
  const ecrit = I.ecrireImpots(candidat); const T = new Function(`${ecrit};return IMPOTS;`)(); assert.deepEqual(JSON.parse(JSON.stringify(T)), JSON.parse(JSON.stringify(candidat)), "le fichier écrit se relit à l'identique");
  verifierTables(ecrit, lire("tarif-electricite.js"), lire("calculs.js")); // les propriétés valent pour 2027
});
t("2027 : indexation de 12 % : refus (seuils hors de la fenêtre) ; document officiel qui contredit : refus", () => {
  refuse(r27(scenario(1.12)).rapport, /indexation attendue entre 0 % et 6 %/);
  refuse(r27(scenario(1.02, (s, p, o) => { o.cra.AB[1][0] += 100; })).rapport, /AB : paliers du jeu/);
  refuse(r27(scenario(1.02, (s, p, o) => { o.t4127.FED.indice = 0.05; })).rapport, /montant personnel fédéral/);
  refuse(r27(scenario(1.02, (s, p) => { p.cpp.baseRate = 0.0575; })).rapport, /rpc taux|RPC : jeu/);
});

// --- Électricité ---
const grilleEt = (f) => { const s = electriciteDepuisDossier(F); f(s); return s; };
const re = (s, annee = 2026, precedent = TARIF_D) => traiter("electricite", { precedent, sources: s, annee, jour: `${annee}-04-02` }).rapport;
t("tarif D : les deux documents d'Hydro-Québec doivent concorder, être de la bonne année et rester plausibles", () => {
  refuse(re(grilleEt((s) => { s.tarifs.t1 = 7.07; })), /la grille .* ≠ le texte des tarifs/);
  refuse(re(grilleEt((s) => { s.grille.annee = 2025; })), /la grille d'Hydro-Québec est pour avril 2025/);
  refuse(re(grilleEt((s) => { s.tarifs = null; })), /texte des tarifs/); assert.equal(re(grilleEt((s) => { s.grille = null; })).resultat, "erreur", "grille illisible : erreur, jamais de mise à jour");
  const s27 = grilleEt((s) => { s.grille = { annee: 2027, avant: { frais: 46.154, t1: 7.065, t2: 11.142 }, apres: { frais: 46.154, t1: 7.277, t2: 11.476 } }; s.tarifs = { annee: 2027, frais: 46.154, t1: 7.277, t2: 11.476 }; });
  const ok = traiter("electricite", { precedent: TARIF_D, sources: s27, annee: 2027, jour: "2027-04-02" }); assert.equal(ok.rapport.resultat, "maj", JSON.stringify(ok.rapport.raisons)); assert.equal(ok.candidat.entreEnVigueur, "2027-04-01");
  verifierTables(lire("impots-tables.js"), E.ecrireElectricite(ok.candidat), lire("calculs.js"));
  s27.grille.apres.t1 = s27.tarifs.t1 = 8.1; refuse(traiter("electricite", { precedent: TARIF_D, sources: s27, annee: 2027, jour: "2027-04-02" }).rapport, /hausse de/);
  const rate = clone(s27); rate.grille.avant.t1 = 6.9; rate.grille.apres.t1 = rate.tarifs.t1 = 7.277; refuse(traiter("electricite", { precedent: TARIF_D, sources: rate, annee: 2027, jour: "2027-04-02" }).rapport, /colonne de l'année précédente/);
});

// --- Réseau : lecture par un lecteur injecté (aucun accès Internet ici) ---
await (async () => {
  const lecteur = async (url) => { if (/raw.githubusercontent/.test(url)) return readFileSync(join(F, "dataset-ca-tax-2026.json"), "utf8"); if (/current-year/.test(url)) return readFileSync(join(F, "cra-paliers-2026.html"), "utf8"); if (/t4127-jul/.test(url)) return readFileSync(join(F, "t4127-juillet-2026.html"), "utf8"); if (/t4032nl/.test(url)) return readFileSync(join(F, "t4032-nl-janvier-2026.html"), "utf8"); throw new Error("HTTP 403 (barrière anti-robot)"); };
  const r = await I.chargerImpots(2026, lecteur);
  assert.ok(r.jeu && r.officiel.cra.FED && r.officiel.t4127.AB && r.officiel.t4032.NL.bpa === 11188);
  assert.ok(r.erreurs.some((e) => /Finances Québec : .*403/.test(e)) && r.erreurs.some((e) => /assurance-emploi/.test(e)), "chaque source illisible est nommée dans les erreurs");
  assert.equal(traiter("impots", { precedent: IMPOTS, sources: r, annee: 2026, jour, acceptes }).rapport.resultat, "refuse", "des sources illisibles ne passent jamais");
  assert.deepEqual(I.urlsImpots(2027).jeu, "https://raw.githubusercontent.com/MashxLabz/canada-tax-data/main/ca-tax-2027.json"); assert.match(I.urlsImpots(2027).financesQc(2027), /AUTFR_RegimeImpot2027\.pdf$/);
  n++; console.log("ok  lecture par le réseau : adresses de l'année, chaque source illisible nommée, refus si une source manque");
})();
console.log(`\n${n} contrôles passés`);
