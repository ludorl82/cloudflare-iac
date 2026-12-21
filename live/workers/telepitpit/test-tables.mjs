// Propriétés des tables annuelles, VALABLES POUR TOUTE ANNÉE : `node live/workers/telepitpit/test-tables.mjs`
// (impots-tables.js, tarif-electricite.js). C'est ce que la mise à jour annuelle (maj/) exécute après avoir
// écrit de nouvelles tables : si une propriété casse, la mise à jour est annulée. Les cas chiffrés à la main
// pour 2026 restent dans test.mjs, ignorés pour les autres années.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const d = dirname(fileURLToPath(import.meta.url));
const lire = (f) => readFileSync(join(d, f), "utf8");
export function verifierTables(texteImpots, texteTarif, calculs) {
  const IMPOTS = new Function(`${texteImpots};return IMPOTS;`)();
  const TARIF_D = new Function(`${texteTarif};return TARIF_D;`)();
  const { taxlibModule, electriciteModule } = new Function(`${calculs};return {taxlibModule, electriciteModule};`)();
  const noms = [];
  const t = (nom, f) => { f(); noms.push(nom); };
  const K = taxlibModule(IMPOTS), E = electriciteModule(TARIF_D);
  const codes = ["QC", "ON", "AB", "BC", "MB", "NB", "NL", "NS", "PE", "SK", "NT", "NU", "YT"];

  t("forme : année, date de vérification, sources, treize territoires", () => {
    assert.ok(Number.isInteger(IMPOTS.annee) && IMPOTS.annee >= 2026 && IMPOTS.annee < 2100);
    assert.match(IMPOTS.verifie, /^\d{4}-\d{2}-\d{2}$/); assert.ok(IMPOTS.verifie >= `${IMPOTS.annee - 1}-06-01`, "vérification trop ancienne pour l'année");
    assert.ok(IMPOTS.sources.length >= 4 && IMPOTS.sources.every(([a, u]) => a && /^https:\/\//.test(u)));
    assert.deepEqual(Object.keys(IMPOTS.provinces).sort(), [...codes].sort());
  });
  t("paliers : 0 d'abord, seuils et taux strictement croissants, taux plausibles ; crédit = premier palier", () => {
    const tous = [["FED", IMPOTS.federal.brackets, IMPOTS.federal.creditRate], ...codes.map((c) => [c, IMPOTS.provinces[c].brackets, IMPOTS.provinces[c].creditRate])];
    for (const [c, br, cr] of tous) {
      assert.equal(br[0][0], 0, c); assert.ok(br.length >= 3 && br.length <= 9, c);
      br.forEach((x, i) => { assert.ok(x[1] > 0.01 && x[1] < 0.5, `${c} taux ${x[1]}`); if (i) { assert.ok(x[0] > br[i - 1][0], `${c} seuils`); assert.ok(x[1] > br[i - 1][1], `${c} taux croissants`); } });
      assert.equal(cr, br[0][1], `${c} : le taux du crédit est celui du premier palier`);
    }
  });
  t("montants personnels, abattement, surtaxe : plausibles", () => {
    const f = IMPOTS.federal; assert.ok(f.bpaMax > f.bpaMin && f.bpaMin > 10000 && f.bpaMax < 30000); assert.ok(f.bpaFrom < f.bpaTo);
    assert.equal(f.bpaFrom, f.brackets[3][0]); assert.equal(f.bpaTo, f.brackets[4][0]);
    for (const c of codes) { const b = IMPOTS.provinces[c].bpa; assert.ok(b === "federal" || (b > 8000 && b < 30000), c); }
    assert.equal(IMPOTS.provinces.YT.bpa, "federal"); assert.equal(IMPOTS.abattementQuebec, 0.165);
    assert.equal(IMPOTS.provinces.ON.surtaxe.length, 2); assert.ok(IMPOTS.provinces.ON.surtaxe[1][0] > IMPOTS.provinces.ON.surtaxe[0][0]);
    assert.ok(IMPOTS.provinces.MB.bpaReduit[1] > IMPOTS.provinces.MB.bpaReduit[0]);
  });
  // Seconde implémentation, écrite à part, des mêmes règles (paliers, crédit de base, abattement, surtaxe, réduction du Manitoba)
  const brut = (br, x) => br.reduce((s, [lo, r], i) => s + Math.max(0, Math.min(x, br[i + 1] ? br[i + 1][0] : Infinity) - lo) * r, 0);
  const bpaF = (x) => { const f = IMPOTS.federal; return x <= f.bpaFrom ? f.bpaMax : x >= f.bpaTo ? f.bpaMin : f.bpaMax - ((f.bpaMax - f.bpaMin) * (x - f.bpaFrom)) / (f.bpaTo - f.bpaFrom); };
  const ref = (c, x) => {
    const f = Math.max(0, brut(IMPOTS.federal.brackets, x) - bpaF(x) * IMPOTS.federal.brackets[0][1]) * (c === "QC" ? 1 - IMPOTS.abattementQuebec : 1);
    const P = IMPOTS.provinces[c]; let b = P.bpa === "federal" ? bpaF(x) : P.bpa;
    if (P.bpaReduit) b = x <= P.bpaReduit[0] ? P.bpa : x >= P.bpaReduit[1] ? 0 : P.bpa * (1 - (x - P.bpaReduit[0]) / (P.bpaReduit[1] - P.bpaReduit[0]));
    let p = Math.max(0, brut(P.brackets, x) - b * P.brackets[0][1]); const base = p;
    for (const [seuil, r] of P.surtaxe ?? []) p += Math.max(0, base - seuil) * r;
    return f + p;
  };
  t("l'impôt de chaque territoire = la seconde implémentation, sur une grille de revenus", () => {
    for (const c of codes) for (let x = 0; x <= 600000; x += 2500) assert.ok(Math.abs(K.total(c, x) - ref(c, x)) < 1e-6, `${c} ${x} : ${K.total(c, x)} ≠ ${ref(c, x)}`);
  });
  t("propriétés : zéro à 0 $, jamais négatif, croissant, pas de saut (≤ 0,60 $ par dollar), taux marginal plausible", () => {
    for (const c of codes) { assert.equal(K.total(c, 0), 0); let prev = 0;
      for (let x = 0; x <= 700000; x += 500) { const v = K.total(c, x); assert.ok(v >= prev - 1e-9 && v >= 0, `${c} ${x}`); assert.ok(v - prev <= 0.6 * 500 + 1e-6, `${c} saut à ${x}`); prev = v; }
      const m = K.calc(c, 1_000_000).marginal; assert.ok(m > 0.40 && m < 0.58, `${c} taux marginal au sommet : ${m}`); }
  });
  t("sous le montant personnel : aucun impôt ; l'impôt moyen reste sous le taux marginal du sommet", () => {
    for (const c of codes) { assert.equal(K.total(c, 5000), 0); assert.ok(K.calc(c, 80000).moyen < K.calc(c, 1_000_000).marginal); }
  });
  t("cotisations : nulles sous l'exemption, plafonnées au maximum, RQAP seulement au Québec", () => {
    const C = IMPOTS.cotisations;
    for (const [k, q] of [["rpc", C.rpc], ["rrq", C.rrq]]) {
      assert.ok(q.taux > 0.04 && q.taux < 0.08 && q.taux2 > 0 && q.taux2 < 0.08 && q.max2 > q.max1 && q.max1 > 50000 && q.exemption === 3500, k);
      const cot = K.cotis(k === "rpc" ? "ON" : "QC", q.max2 + 100000, {}).regime; assert.ok(Math.abs(cot - ((q.max1 - q.exemption) * q.taux + (q.max2 - q.max1) * q.taux2)) < 0.01, k + " maximum");
      assert.equal(K.cotis(k === "rpc" ? "ON" : "QC", 2000, {}).regime, 0);
    }
    assert.ok(Math.abs(K.cotis("ON", 1e6, {}).ae - C.ae.taux * C.ae.max) < 0.01); assert.ok(Math.abs(K.cotis("QC", 1e6, {}).ae - C.aeQc.taux * C.aeQc.max) < 0.01);
    assert.ok(C.aeQc.taux < C.ae.taux); assert.ok(Math.abs(K.cotis("QC", 1e6, {}).rqap - C.rqap.taux * C.rqap.max) < 0.01); assert.equal(K.cotis("ON", 1e6, {}).rqap, 0);
  });
  t("tarif D : date d'entrée en vigueur, tranches, seuil, coût d'un appareil", () => {
    assert.match(TARIF_D.entreEnVigueur, /^\d{4}-04-01$/); assert.match(TARIF_D.verifie, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(TARIF_D.fraisAccesParJour > 20 && TARIF_D.fraisAccesParJour < 100 && TARIF_D.tranche1 > 3 && TARIF_D.tranche1 < 15 && TARIF_D.tranche2 > TARIF_D.tranche1 && TARIF_D.tranche2 < 25 && TARIF_D.seuilKwhParJour === 40);
    const r = E.cout(1000, 1, 1, TARIF_D.tranche1, false); assert.ok(Math.abs(r.jour - TARIF_D.tranche1 / 100) < 1e-12);
    assert.ok(Math.abs(E.cout(1000, 1, 1, TARIF_D.tranche1, true).jour - (TARIF_D.tranche1 / 100) * 1.14975) < 1e-12);
  });
  return { noms, IMPOTS, TARIF_D };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { noms } = verifierTables(lire("impots-tables.js"), lire("tarif-electricite.js"), lire("calculs.js"));
  noms.forEach((x) => console.log("ok  " + x));
  console.log(`\n${noms.length} contrôles passés`);
}
