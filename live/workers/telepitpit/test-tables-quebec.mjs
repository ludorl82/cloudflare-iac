// Propriétés des tables annuelles du Québec (taxe de bienvenue, CELI, frais de garde) : `node live/workers/telepitpit/test-tables-quebec.mjs`
// Elles valent pour TOUTE année (la mise à jour annuelle réécrit ces fichiers) : seuils croissants, taux décroissants,
// plafonds cohérents, et un second calcul, écrit autrement, qui doit donner les mêmes résultats que celui de la page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const d = dirname(fileURLToPath(import.meta.url));
const lire = (f) => readFileSync(join(d, f), "utf8");
const charger = (src, nom) => new Function(`${src};return ${nom};`)();
const modules = (calculs) => new Function(`${calculs};return { bienvenueModule, celiModule, gardeModule, loyerModule, rqapModule, aeModule, enfantsModule, maisonModule };`)();
const DATE = /^\d{4}-\d{2}-\d{2}$/;
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };

export function verifierQuebec({ bienvenue, celi, garde, calculs, tal, rqap, ae, enfants, maison }) {
  const B = charger(bienvenue, "BIENVENUE"), C = charger(celi, "CELI"), G = charger(garde, "GARDE"), M = modules(calculs);
  if (tal) verifierLot2({ tal, rqap, ae, enfants, maison, M });
  // ---- Taxe de bienvenue ----
  assert.match(B.verifie, DATE);
  const annees = Object.keys(B.annees).map(Number);
  assert.deepEqual(annees, [...annees].sort((a, b) => a - b), "exercices dans l'ordre");
  assert.ok(B.annees[B.exercice], "l'exercice en cours est dans la table");
  for (const a of annees) {
    const v = B.annees[a];
    assert.ok(v.seuils.length === 2 && v.seuils[0] > 0 && v.seuils[1] > v.seuils[0], `seuils de ${a}`);
    if (a > annees[0]) assert.ok(v.seuils[0] >= B.annees[a - 1].seuils[0] && v.seuils[1] >= B.annees[a - 1].seuils[1], `les seuils de ${a} ne baissent pas`);
    if (v.montreal) {
      const tr = v.montreal;
      assert.equal(tr[tr.length - 1][0], null, "dernière tranche sans limite");
      assert.deepEqual([tr[0][0], tr[1][0]], v.seuils, `les deux premiers seuils de Montréal ${a} sont ceux de la province`);
      assert.ok(tr.slice(0, -1).every((x, i) => i === 0 || x[0] > tr[i - 1][0]), "tranches croissantes");
      assert.ok(tr.every((x, i) => i === 0 || x[1] > tr[i - 1][1]), "taux croissants");
      assert.deepEqual(tr.slice(0, 3).map((x) => x[1]), [0.005, 0.01, 0.015]);
    }
  }
  const c = B.credit;
  assert.equal(c.maximum, c.exoneration + c.taux * c.plafondTranche, "le maximum du crédit = exonération + part de la tranche");
  // second calcul : formule fermée par min/max, comparée au module pour des prix tirés au hasard
  const K = M.bienvenueModule(B);
  let g = 99;
  for (const a of annees) for (let i = 0; i < 400; i++) {
    g = (g * 48271) % 2147483647;
    const prix = g % 4000000, [s1, s2] = B.annees[a].seuils;
    const base = Math.min(prix, s1) * 0.005 + Math.max(0, Math.min(prix, s2) - s1) * 0.01 + Math.max(0, prix - s2) * 0.015;
    assert.ok(Math.abs(K.calcul({ prix, ville: "autre", annee: a }).droit - Math.round(base * 100) / 100) < 0.011, `base ${a} ${prix}`);
    const mt = B.annees[a].montreal;
    if (mt) { let tot = 0, bas = 0; for (const [h, r] of mt) { const fin = h === null ? prix : Math.min(prix, h); if (fin > bas) tot += (fin - bas) * r; if (h === null || prix <= h) break; bas = h; } assert.ok(Math.abs(K.calcul({ prix, ville: "montreal", annee: a }).droit - Math.round(tot * 100) / 100) < 0.011, `Montréal ${a} ${prix}`); }
  }
  // ---- CELI ----
  assert.match(C.verifie, DATE);
  const ys = Object.keys(C.plafonds).map(Number).sort((a, b) => a - b);
  assert.equal(ys[0], 2009); assert.ok(ys.every((y, i) => y === 2009 + i), "un plafond par année depuis 2009, sans trou"); assert.ok(C.plafonds[C.annee], "le plafond de l'année en cours est dans la table");
  assert.ok(ys.every((y) => C.plafonds[y] % 500 === 0 && C.plafonds[y] >= 5000 && C.plafonds[y] <= 20000), "plafonds arrondis au 500 $ près, plausibles");
  assert.ok(ys.every((y, i) => i === 0 || y === 2016 || C.plafonds[y] >= C.plafonds[y - 1]), "les plafonds ne baissent pas (sauf 2016, après le 10 000 $ de 2015)");
  assert.ok(C.celiapp.annuel > 0 && C.celiapp.vie >= C.celiapp.annuel && C.celiapp.report <= C.celiapp.annuel && C.celiapp.depuis >= 2023);
  const Kc = M.celiModule(C), cumul = (de, a) => ys.filter((y) => y >= de && y <= a).reduce((s, y) => s + C.plafonds[y], 0);
  for (const nais of [1950, 1985, 1991, 2000, 2007]) assert.equal(Kc.droits({ naissance: nais, annee: C.annee, cotise: 0, retraitsAvant: 0, retraitsCetteAnnee: 0 }).cumul, cumul(Math.max(2009, nais + 18), C.annee), "cumul né en " + nais);
  // ---- Frais de garde ----
  assert.match(G.verifie, DATE);
  assert.ok(G.paliers.every((x, i) => i === 0 || (x[0] > G.paliers[i - 1][0] && x[1] < G.paliers[i - 1][1])), "paliers croissants, taux décroissants");
  assert.ok(G.tauxMin < G.paliers[G.paliers.length - 1][1] && G.paliers[0][1] <= 0.9 && G.tauxMin >= 0.5, "taux plausibles");
  assert.ok(G.plafonds.handicap > G.plafonds.moins7 && G.plafonds.moins7 > G.plafonds.autre && G.plafonds.autre > 3000, "plafonds ordonnés");
  assert.ok(G.cpe.tarifJour > 4 && G.cpe.tarifJour < 25, "tarif de la contribution réduite plausible");
  assert.ok(G.ageMax >= 7 && G.ageMax <= 16);
  const Kg = M.gardeModule(G);
  for (const rev of [0, 20000, G.paliers[0][0], G.paliers[0][0] + 1, 60000, G.paliers[G.paliers.length - 1][0], G.paliers[G.paliers.length - 1][0] + 1, 500000]) {
    const attendu = (G.paliers.find((x) => rev <= x[0]) || [0, G.tauxMin])[1];
    assert.equal(Kg.taux(rev), attendu, "taux à " + rev);
  }
  const r = Kg.comparer({ revenu: 70000, moins7: 2, autres: 1, frais: 40000, jours: 260 });
  assert.equal(r.credit.plafond, 2 * G.plafonds.moins7 + G.plafonds.autre); assert.ok(Math.abs(r.cpe.annuel - G.cpe.tarifJour * 260 * 3) < 1e-6, "CPE : tarif × jours × enfants");
}

// ---- Lot 2 : loyer (TAL), RQAP, assurance-emploi, allocations pour enfants, maison neuve ----
function verifierLot2({ tal, rqap, ae, enfants, maison, M }) {
  const T = charger(tal, "TAL"), R = charger(rqap, "RQAP"), A = charger(ae, "AE"), E = charger(enfants, "ENFANTS"), X = charger(maison, "MAISON");
  for (const o of [T, R, A, E, X]) assert.match(o.verifie, DATE);
  // TAL : périodes de l'avril au 1er avril suivant, de la plus récente à la plus ancienne, sans trou ; pourcentages plausibles
  assert.equal(T.periodes[0].annee, T.annee, "la période la plus récente est celle de l'année de la table");
  T.periodes.forEach((p, i) => { assert.equal(p.debut, `${p.annee}-04-02`); assert.equal(p.fin, `${p.annee + 1}-04-01`); assert.ok(p.base >= 0 && p.base <= 0.08 && p.services >= 0 && p.services <= 0.12 && p.immobilisation >= 0 && p.immobilisation <= 0.12, "pourcentages plausibles " + p.annee); if (i) assert.equal(p.annee, T.periodes[i - 1].annee - 1, "périodes consécutives"); });
  const Kt = M.loyerModule(T), p0 = T.periodes[0], r = Kt.calcul({ loyer: 1000, annee: T.annee, services: 0, logements: 1 });
  assert.ok(Math.abs(r.total - 1000 * p0.base) < 1e-9 && Math.abs(r.nouveau - 1000 * (1 + p0.base)) < 1e-9, "loyer : 1 000 $ × base");
  // RQAP : cotisations maximales rondes ; durées et pourcentages cohérents
  assert.ok(R.maximum >= 60000 && R.maximum <= 200000 && R.cotisation.salarie > 0.001 && R.cotisation.salarie < 0.01 && R.cotisation.employeur > R.cotisation.salarie && R.cotisation.autonome > R.cotisation.employeur, "RQAP : taux plausibles et ordonnés");
  const { base, particulier } = R.regimes;
  assert.equal(base.parentalesA[0] + base.parentalesB[0], 32); assert.equal(particulier.parentalesA[0] + particulier.parentalesB[0], 25);
  assert.ok(base.maternite[0] > particulier.maternite[0] && base.maternite[1] < particulier.maternite[1] && base.paternite[0] > particulier.paternite[0] && base.paternite[1] < particulier.paternite[1], "base : plus de semaines, pourcentage plus bas");
  for (const g of [base, particulier]) for (const k of ["maternite", "paternite", "unique", "parentalesA", "parentalesB", "additionnelles"]) assert.ok(Number.isInteger(g[k][0]) && g[k][0] >= 0 && g[k][1] > 0.4 && g[k][1] <= 1, k);
  const Kr = M.rqapModule(R);
  for (const reg of ["base", "particulier"]) { const x = Kr.calcul({ revenu: R.maximum * 2, regime: reg, parent: "naissance" }); assert.ok(Math.abs(x.hebdoMoyen - R.maximum / 52) < 1e-9); assert.equal(x.semaines, R.regimes[reg].maternite[0] + R.regimes[reg].parentalesA[0] + R.regimes[reg].parentalesB[0]); }
  // AE
  assert.ok(Math.abs(A.maximumHebdo - (A.maximumAssurable * A.taux) / 52) <= 1, "AE : le maximum publié = 55 % du maximum assurable ÷ 52, à 1 $ près"); assert.ok(A.taux > 0.4 && A.taux < 0.7 && A.maximumAssurable > 40000);
  // Enfants
  assert.match(E.periode, /^juillet \d{4} à juin \d{4}$/); const an = +/juillet (\d{4})/.exec(E.periode)[1]; assert.equal(E.anneeBase, an - 1); assert.equal(+/à juin (\d{4})/.exec(E.periode)[1], an + 1);
  const a = E.ace; assert.ok(a.moins6 > a.de6a17 && a.seuils[1] > a.seuils[0] && a.taux1.length === 4 && a.taux2.length === 4 && a.fixe2.length === 4);
  a.taux1.forEach((x, i) => { if (i) { assert.ok(x > a.taux1[i - 1] && a.taux2[i] > a.taux2[i - 1] && a.fixe2[i] > a.fixe2[i - 1], "taux croissants avec le nombre d'enfants"); } assert.ok(Math.abs(a.fixe2[i] - x * (a.seuils[1] - a.seuils[0])) <= 1, `réduction continue au second seuil, ${i + 1} enfant(s)`); });
  const f = E.af; assert.ok(f.maximum > f.minimum && f.monoMaximum > f.monoMinimum && f.seuilCouple > f.seuilMono && f.taux > 0 && f.taux < 0.2 && f.scolaire > 50 && f.handicapMensuel > 100);
  const Ke = M.enfantsModule(E); assert.equal(Ke.ace({ revenu: 0, moins6: 1, de6a17: 0 }).annuel, a.moins6); assert.equal(Ke.af({ revenu: 0, famille: "couple", enfants: 1, scolaires: 0, handicapes: 0 }).base, f.maximum);
  // Maison neuve : les maximums sont les taux légaux appliqués aux valeurs pleines
  assert.ok(Math.abs(X.tps.premiere.maximum - X.tps.taux * X.tps.premiere.pleinJusqua) < 1, "première habitation : maximum = 5 % de la valeur pleine"); assert.ok(Math.abs(X.tvq.maximum - X.tvq.tauxRemboursement * X.tvq.taux * X.tvq.pleinJusqua) < 1, "TVQ : maximum = 50 % de la TVQ sur la valeur pleine"); assert.ok(Math.abs(X.tps.rhn.maximum - X.tps.rhn.taux * X.tps.taux * X.tps.rhn.pleinJusqua) < 1, "RHN : maximum = 36 % de la TPS sur la valeur pleine");
  for (const o of [X.tps.rhn, X.tps.premiere, X.tvq]) assert.ok(o.pleinJusqua < o.nulA && o.maximum > 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  t("tables du Québec : bienvenue, CELI, frais de garde, loyer, RQAP, assurance-emploi, allocations, maison neuve (propriétés valables pour toute année)", () => verifierQuebec({ bienvenue: lire("bienvenue-tables.js"), celi: lire("celi-tables.js"), garde: lire("garde-tables.js"), calculs: lire("calculs.js"), tal: lire("tal-tables.js"), rqap: lire("rqap-tables.js"), ae: lire("ae-tables.js"), enfants: lire("enfants-tables.js"), maison: lire("maison-neuve-tables.js") }));
  console.log(`\n${n} contrôles passés`);
}
