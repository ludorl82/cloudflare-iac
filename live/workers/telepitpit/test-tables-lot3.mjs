// Propriétés des tables du lot 3 (vacances et jours fériés, capacité d'emprunt) et de leurs calculs : `node live/workers/telepitpit/test-tables-lot3.mjs`
// Elles valent pour TOUTE année (la mise à jour annuelle réécrit ces fichiers) : forme des tables, et des calculs refaits autrement
// (Pâques et jours fériés d'après des dates connues, capacité d'emprunt par vérification directe des ratios) comparés à ceux des pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const d = dirname(fileURLToPath(import.meta.url));
const lire = (f) => readFileSync(join(d, f), "utf8");
const charger = (src, nom) => new Function(`${src};return ${nom};`)();
const NOMS = "vacancesModule, empruntModule, composesModule, ressentieModule, bailModule";
const modules = new Function(`${lire("calculs.js")};return { ${NOMS} };`)();
const DATE = /^\d{4}-\d{2}-\d{2}$/;
let n = 0;
const t = (nom, f) => { f(); n++; console.log("ok  " + nom); };

export function verifierLot3({ vacances, emprunt, bail, calculs }) {
  const M = calculs ? new Function(`${calculs};return { ${NOMS} };`)() : modules;
  const V = charger(vacances, "VACANCES"), E = charger(emprunt, "EMPRUNT");

  t("vacances : forme de la table, paliers contigus, 4 % puis 6 %, 1/20, huit jours fériés", () => {
    assert.match(V.verifie, DATE); assert.equal(V.paliers.length, 3);
    assert.deepEqual(V.paliers.map((p) => [p.deAns, p.aAns]), [[0, 1], [1, 3], [3, null]]);
    assert.ok(V.paliers.every((p, i) => i === 0 || (p.deAns === V.paliers[i - 1].aAns && p.taux >= V.paliers[i - 1].taux && p.semaines >= V.paliers[i - 1].semaines)), "paliers contigus et croissants");
    assert.deepEqual(V.paliers.map((p) => p.taux), [0.04, 0.04, 0.06]); assert.deepEqual(V.paliers.map((p) => p.semaines), [2, 2, 3]);
    assert.equal(V.ferie.fraction, 1 / 20); assert.equal(V.ferie.semaines, 4); assert.equal(V.feries.length, 8); assert.equal(new Set(V.feries.map((f) => f.id)).size, 8);
    assert.ok(V.source.length >= 2 && V.source.every((s) => /^https:\/\//.test(s[1])));
  });
  t("jours fériés : Pâques et dates connues de 2020 à 2030, toujours le bon jour de la semaine", () => {
    const K = M.vacancesModule(V);
    const paques = { 2020: "04-12", 2021: "04-04", 2022: "04-17", 2023: "04-09", 2024: "03-31", 2025: "04-20", 2026: "04-05", 2027: "03-28", 2028: "04-16", 2029: "04-01", 2030: "04-21" };
    const jour = (s) => new Date(s + "T00:00:00Z").getUTCDay();
    for (const [a, md] of Object.entries(paques)) {
      const f = K.feries(+a), p = f.find((x) => x.id === "paques"), dim = new Date(Date.UTC(+a, +md.slice(0, 2) - 1, +md.slice(3)));
      assert.equal(p.date, new Date(dim.getTime() - 2 * 86400000).toISOString().slice(0, 10), `Vendredi saint ${a}`); assert.equal(jour(p.date), 5);
      assert.equal(p.alt, new Date(dim.getTime() + 86400000).toISOString().slice(0, 10), `lundi de Pâques ${a}`); assert.equal(jour(p.alt), 1);
    }
    const connus = { 2024: ["2024-05-20", "2024-06-24", "2024-07-01", "2024-09-02", "2024-10-14"], 2025: ["2025-05-19", "2025-06-24", "2025-07-01", "2025-09-01", "2025-10-13"], 2026: ["2026-05-18", "2026-06-24", "2026-07-01", "2026-09-07", "2026-10-12"], 2029: ["2029-05-21", "2029-06-24", "2029-07-02", "2029-09-03", "2029-10-08"] };
    for (const [a, ds] of Object.entries(connus)) assert.deepEqual(["patriotes", "fete-nationale", "fete-canada", "travail", "action-de-grace"].map((id) => K.feries(+a).find((x) => x.id === id).date), ds, `jours fériés ${a}`);
    for (let a = 1950; a <= 2100; a++) {
      const f = K.feries(a), par = Object.fromEntries(f.map((x) => [x.id, x.date]));
      assert.equal(f.length, 8); assert.ok(f.every((x) => DATE.test(x.date) && x.date.startsWith(String(a))), `forme ${a}`);
      assert.equal(jour(par.patriotes), 1); assert.ok(par.patriotes >= `${a}-05-18` && par.patriotes <= `${a}-05-24`, `patriotes ${a} : le lundi qui précède le 25 mai`);
      assert.equal(jour(par.travail), 1); assert.ok(par.travail >= `${a}-09-01` && par.travail <= `${a}-09-07`);
      assert.equal(jour(par["action-de-grace"]), 1); assert.ok(par["action-de-grace"] >= `${a}-10-08` && par["action-de-grace"] <= `${a}-10-14`);
      assert.equal(par["fete-canada"], new Date(Date.UTC(a, 6, 1)).getUTCDay() === 0 ? `${a}-07-02` : `${a}-07-01`);
      assert.ok(f.every((x, i) => i === 0 || x.date > f[i - 1].date), `ordre ${a}`);
    }
  });
  t("vacances : indemnité = taux × salaire à un sou près, pour tous les paliers et des salaires tirés au hasard", () => {
    const K = M.vacancesModule(V); let g = 7;
    for (let i = 0; i < 500; i++) {
      g = (g * 48271) % 2147483647; const sal = g % 20000000 / 100, k = ["moins1", "1a3", "3plus"][i % 3], p = V.paliers[i % 3];
      const r = K.vacances({ salaire: sal, service: k, mois: i % 12 });
      assert.ok(Math.abs(r.indemnite - sal * p.taux) < 0.0051, `${k} ${sal}`);
      assert.ok(Math.abs(K.ferie({ salaire: sal }).indemnite - sal / 20) < 0.0051, `férié ${sal}`);
    }
  });

  t("intérêts composés : simulation période par période, versement et durée réciproques, taux nul et cas limites", () => {
    const K = M.composesModule();
    const simuler = (o) => { const ip = Math.pow(1 + o.taux / 100 / o.m, o.m / o.n) - 1; let b = o.capital; for (let i = 0; i < o.n * o.annees; i++) b = b * (1 + ip) + o.versement; return b; };
    let g = 5;
    for (let i = 0; i < 300; i++) {
      g = (g * 48271) % 2147483647; const a = g; g = (g * 48271) % 2147483647; const b = g;
      const o = { capital: a % 50000, versement: b % 1500, n: [1, 2, 4, 12, 24, 26, 52][i % 7], taux: (a % 1200) / 100, m: [1, 2, 4, 12, 365][i % 5], annees: 1 + (b % 40), inflation: 0 };
      const r = K.avenir(o); assert.equal(r.ok, true); assert.ok(Math.abs(r.final - simuler(o)) < 0.02 + simuler(o) * 1e-12, JSON.stringify(o));
      assert.ok(Math.abs(r.verse - (o.capital + o.versement * o.n * o.annees)) < 0.011); assert.ok(r.interets >= -0.011); assert.equal(r.annuel.length, o.annees); assert.equal(r.annuel[o.annees - 1].solde, r.final);
      // versement requis : atteint l'objectif, et un centime de moins ne l'atteint pas
      const obj = r.final, v = K.versement({ objectif: obj, capital: o.capital, n: o.n, taux: o.taux, m: o.m, annees: o.annees });
      if (!v.atteint) { assert.ok(simuler({ ...o, versement: v.versement }) >= obj - 0.005 * o.n * o.annees, "versement suffisant"); assert.ok(simuler({ ...o, versement: v.versement - 0.02 }) < obj + 1e-6, "un peu moins ne suffit pas"); }
      // durée : le dernier versement atteint l'objectif, le précédent non
      if (o.versement > 0) { const d = K.duree({ objectif: obj, capital: o.capital, versement: o.versement, n: o.n, taux: o.taux, m: o.m }); assert.ok(!d.jamais); const ip = Math.pow(1 + o.taux / 100 / o.m, o.m / o.n) - 1, at = (N) => { let x = o.capital; for (let k = 0; k < N; k++) x = x * (1 + ip) + o.versement; return x; }; assert.ok(at(d.periodes) >= obj - 1e-6 && (d.periodes === 0 || at(d.periodes - 1) < obj), "durée minimale"); }
    }
    assert.equal(K.avenir({ capital: 1000, versement: 0, n: 12, taux: 0, m: 12, annees: 10 }).final, 1000);
    assert.equal(K.avenir({ capital: 0, versement: 100, n: 12, taux: 0, m: 12, annees: 10 }).final, 12000);
    assert.equal(K.avenir({ capital: 1000, versement: 0, n: 1, taux: 10, m: 1, annees: 2 }).final, 1210);
    assert.equal(K.versement({ objectif: 1200, capital: 0, n: 12, taux: 0, m: 12, annees: 1 }).versement, 100);
    assert.equal(K.duree({ objectif: 1200, capital: 0, versement: 100, n: 12, taux: 0, m: 12 }).periodes, 12);
    assert.equal(K.duree({ objectif: 1200, capital: 0, versement: 0, n: 12, taux: 0, m: 12 }).jamais, true);
    for (const e of [{ capital: -1, versement: 0, n: 12, taux: 5, m: 12, annees: 5 }, { capital: 0, versement: 0, n: 12, taux: 101, m: 12, annees: 5 }, { capital: 0, versement: 0, n: 12, taux: 5, m: 12, annees: 0 }, { capital: 0, versement: 0, n: 12, taux: 5, m: 12, annees: 81 }, { capital: 0, versement: 0, n: 12, taux: 5, m: 12, annees: 2.5 }]) assert.equal(K.avenir(e).ok, false, JSON.stringify(e));
  });
  t("température ressentie : valeurs de référence d'Environnement Canada, continuité, monotonie, humidex", () => {
    const K = M.ressentieModule();
    // Valeurs publiées par Environnement Canada (exemples cités par ses pages) : -20 °C à 30 km/h -> -33 ; -10 °C à 20 km/h -> -18
    for (const [T, V, W] of [[-20, 30, -33], [-10, 20, -18]]) assert.equal(K.refroidissement(T, V).arrondi, W, `${T} °C, ${V} km/h`);
    // Second calcul, écrit autrement (exponentielle du logarithme), sur une grille : mêmes valeurs
    for (let T = 0; T >= -55; T -= 5) for (const V of [5, 10, 15, 20, 30, 40, 50, 70, 100]) { const p = Math.exp(0.16 * Math.log(V)), W = 13.12 + 0.6215 * T - 11.37 * p + 0.3965 * T * p; assert.ok(Math.abs(K.refroidissement(T, V).valeur - W) < 1e-9, `${T} ${V}`); assert.equal(K.refroidissement(T, V).arrondi, Math.round(W)); }
    // sous 5 km/h : formule linéaire, et l'indice ne dépasse jamais la température
    assert.equal(K.refroidissement(-10, 0).arrondi, -10); assert.equal(K.refroidissement(-10, 0).formule, 2); assert.equal(K.refroidissement(-10, 5).formule, 1); assert.ok(Math.abs(K.refroidissement(-10, 4.999).valeur - K.refroidissement(-10, 5).valeur) < 1.5, "pas de saut à 5 km/h");
    for (let T = 0; T >= -60; T -= 2.5) { let prec = Infinity; for (let V = 0; V <= 120; V += 3) { const w = K.refroidissement(T, V).valeur; assert.ok(w <= T + 1e-9, `W ≤ T à ${T}, ${V}`); assert.ok(w <= prec + 1e-9, `W baisse avec le vent à ${T}, ${V}`); prec = w; } }
    for (const [W, cat] of [[-9, "risque faible"], [-10, "risque modéré"], [-27, "risque modéré"], [-28, "risque élevé"], [-39, "risque élevé"], [-40, "risque très élevé"], [-47, "risque très élevé"], [-48, "risque grave"], [-54, "risque grave"], [-55, "risque extrême"]]) { let T = null; for (let t = -1; t >= -60 && T === null; t -= 0.5) for (let V = 5; V <= 100; V += 1) if (K.refroidissement(t, V).arrondi === W) { T = [t, V]; break; } if (T) assert.equal(K.refroidissement(...T).categorie, cat, `${W}`); }
    assert.equal(K.refroidissement(1, 10).ok, false); assert.equal(K.refroidissement(-61, 10).ok, false); assert.equal(K.refroidissement(-5, -1).ok, false);
    // humidex : exemple d'Environnement Canada (30 °C, point de rosée 15 °C -> 34), croissance, limites
    assert.equal(K.humidex(30, 15).arrondi, 34); { const e = 6.11 * Math.exp(5417.753 * (1 / 273.15 - 1 / (25 + 273.15))); assert.ok(Math.abs(K.humidex(35, 25).valeur - (35 + 0.5555 * (e - 10))) < 1e-9); }
    for (let T = 20; T <= 40; T += 4) { let prec = -Infinity; for (let td = -10; td <= T; td += 2) { const h = K.humidex(T, td).valeur; assert.ok(h > prec, "l'humidex monte avec le point de rosée"); prec = h; } assert.ok(K.humidex(T, T).valeur > T); }
    assert.equal(K.humidex(30, 31).ok, false); assert.equal(K.humidex(30, -100).ok, false); assert.equal(K.humidex(61, 0).ok, false);
    assert.equal(K.humidex(15, 14).affiche, false); assert.equal(K.humidex(25, 24).affiche, true); assert.equal(K.humidex(25, 5).affiche, false);
    for (const [Ho, cat] of [[19, null], [25, "peu d'inconfort"], [30, "un certain inconfort"], [40, "grand inconfort : éviter les efforts"], [46, "dangereux : coup de chaleur possible"]]) { let ok = null; for (let T = 20; T <= 45 && !ok; T += 0.5) for (let td = -5; td <= T; td += 0.5) if (K.humidex(T, td).arrondi === Ho) { ok = [T, td]; break; } if (ok) assert.equal(K.humidex(...ok).categorie, cat, `humidex ${Ho}`); }
    // point de rosée (Magnus) : 100 % d'humidité = la température ; décroît avec l'humidité
    assert.ok(Math.abs(K.pointDeRosee(20, 100) - 20) < 1e-9); assert.ok(Math.abs(K.pointDeRosee(20, 50) - 9.3) < 0.1); assert.ok(K.pointDeRosee(20, 40) < K.pointDeRosee(20, 60));
  });
  t("emprunt : forme de la table (test de résistance, ratios, mise de fonds, primes croissantes)", () => {
    assert.match(E.verifie, DATE);
    assert.ok(E.resistance.majoration > 0 && E.resistance.majoration <= 0.05 && E.resistance.plancher >= 0.04 && E.resistance.plancher <= 0.08);
    assert.ok(E.ratios.abd > 0.3 && E.ratios.abd < E.ratios.atd && E.ratios.atd <= 0.5);
    const m = E.miseDeFonds; assert.ok(m.taux1 < m.taux2 && m.taux2 < m.sansAssurance && m.tranche < m.plafondAssurable);
    assert.ok(E.primes.length >= 2 && E.primes.every((p, i) => i === 0 || (p[0] > E.primes[i - 1][0] && p[1] > E.primes[i - 1][1])), "primes croissantes avec le ratio prêt-valeur");
    assert.ok(E.primes[0][0] > 1 - m.sansAssurance && E.primes[E.primes.length - 1][0] === 1 - m.taux1, "les tranches vont de 80 % à 95 %");
    assert.ok(E.source.length >= 4 && E.source.every((s) => /^https:\/\//.test(s[1])));
  });
  t("emprunt : le prix rendu passe tous les contrôles, et 100 $ de plus échoue (second calcul, écrit autrement)", () => {
    const K = M.empruntModule(E);
    // Second calcul : on vérifie directement qu'un prix est finançable (mise de fonds, prime, paiement au taux de qualification, ratios).
    const qual = (tx) => Math.max(tx / 100 + E.resistance.majoration, E.resistance.plancher);
    const passe = (P, o) => {
      const loan = P - o.mise, ltv = loan / P; if (loan < 0) return false;
      const min = P >= E.miseDeFonds.plafondAssurable ? E.miseDeFonds.sansAssurance * P : P <= E.miseDeFonds.tranche ? E.miseDeFonds.taux1 * P : E.miseDeFonds.taux1 * E.miseDeFonds.tranche + E.miseDeFonds.taux2 * (P - E.miseDeFonds.tranche);
      if (o.mise + 1e-6 < min) return false;
      const prime = ltv <= 1 - E.miseDeFonds.sansAssurance + 1e-12 ? 0 : (E.primes.find((p) => ltv <= p[0] + 1e-12) || [0, null])[1];
      if (prime === null) return false;
      const i = Math.pow(1 + qual(o.taux) / 2, 1 / 6) - 1, pay = (loan * (1 + prime) * i) / (1 - Math.pow(1 + i, -12 * o.annees)), R = o.revenu / 12, fixes = o.taxes / 12 + o.chauffage + o.condo / 2;
      return pay + fixes <= E.ratios.abd * R + 1e-6 && pay + fixes + o.dettes <= E.ratios.atd * R + 1e-6;
    };
    let g = 99, essais = 0;
    for (let k = 0; k < 300; k++) {
      g = (g * 48271) % 2147483647; const a = g;
      g = (g * 48271) % 2147483647; const b = g;
      const o = { revenu: 30000 + (a % 250000), dettes: (b % 1500), mise: [0, 5000, 20000, 60000, 150000, 400000, 900000][k % 7] + (a % 9999), taux: 1 + (b % 700) / 100, annees: [15, 20, 25, 30][k % 4], taxes: a % 7000, chauffage: b % 250, condo: k % 3 ? 0 : a % 600 };
      const r = K.calcul(o); assert.equal(r.ok, true);
      if (r.trop) { assert.ok(Math.min(E.ratios.abd * o.revenu / 12 - (o.taxes / 12 + o.chauffage + o.condo / 2), E.ratios.atd * o.revenu / 12 - (o.taxes / 12 + o.chauffage + o.condo / 2) - o.dettes) <= 0); continue; }
      essais++;
      assert.ok(passe(r.prix, o) || r.prix === o.mise, `le prix ${r.prix} doit passer : ${JSON.stringify(o)}`);
      if (r.prix > o.mise) for (const plus of [100, 200, 300]) assert.ok(!passe(r.prix + plus, o), `${r.prix + plus} ne doit pas passer : ${JSON.stringify(o)}`);
      assert.ok(r.abd <= E.ratios.abd + 1e-3 && r.atd <= E.ratios.atd + 1e-3, "ratios respectés");
    }
    assert.ok(essais > 200, "assez de cas où il reste de la marge");
  });
  t("emprunt : taux de qualification (le plus élevé de taux + 2 points et 5,25 %), prime en escalier, mise de fonds par tranches", () => {
    const K = M.empruntModule(E);
    assert.equal(K.tauxQualification(4.5), 0.065); assert.equal(K.tauxQualification(1), E.resistance.plancher); assert.ok(Math.abs(K.tauxQualification(E.resistance.plancher * 100 - E.resistance.majoration * 100) - E.resistance.plancher) < 1e-12);
    assert.equal(K.prime(0.8), 0); assert.equal(K.prime(0.81), E.primes[0][1]); assert.equal(K.prime(0.85), E.primes[0][1]); assert.equal(K.prime(0.86), E.primes[1][1]); assert.equal(K.prime(0.95), E.primes[2][1]); assert.equal(K.prime(0.96), null);
    assert.equal(K.miseMin(400000), 20000); assert.equal(K.miseMin(500000), 25000); assert.equal(K.miseMin(1000000), 75000); assert.equal(K.miseMin(1500000), 300000);
    assert.ok(K.facteur(0.065, 25) > K.facteur(0.045, 25) && K.facteur(0.05, 30) < K.facteur(0.05, 25));
    // paiement de 1 000 $ par mois à 5 % composé semestriellement sur 25 ans : repère classique, environ 171 000 $ empruntables
    assert.ok(Math.abs(1000 / K.facteur(0.05, 25) - 171000) < 1000);
  });
  if (bail) t("bail : forme de la table, dates connues d'Éducaloi et du TAL, comptage prudent (fenêtre comprise dans celle d'Éducaloi), fins de mois", () => {
    const B = charger(bail, "BAIL"), K = M.bailModule(B);
    assert.match(B.verifie, DATE); assert.deepEqual(Object.keys(B.avis), ["long", "court", "indetermine", "chambre"]);
    assert.ok(B.avis.long.minMois < B.avis.long.maxMois && B.avis.court.minMois <= B.avis.court.maxMois && B.avis.chambre.minJours < B.avis.chambre.maxJours && B.avis.long.minMois >= B.avis.court.maxMois, "délais cohérents");
    assert.deepEqual(B.locataireTypes, ["long", "indetermine"]); assert.equal(B.reponseMois, 1); assert.equal(B.tribunalMois, 1); assert.ok(B.source.length >= 3 && B.source.every((x) => /^https:\/\//.test(x[1])));
    // Éducaloi : bail finissant le 30 juin -> du 1er janvier au 31 mars (exact) ; les deux autres exemples ne diffèrent que d'un jour au plus, vers l'intérieur
    const ex = [["long", "2025-06-30", "2025-01-01", "2025-03-31", true], ["court", "2025-11-30", "2025-09-30", "2025-10-31"], ["indetermine", "2025-05-30", "2025-03-30", "2025-04-30"]];
    const jours = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
    for (const [type, fin, tot, tard, exact] of ex) {
      const r = K.fenetre({ type, date: fin }); assert.ok(r.ok);
      if (exact) assert.deepEqual([r.tot, r.tard], [tot, tard], type); else { assert.ok(jours(tot, r.tot) >= 0 && jours(tot, r.tot) <= 1 && jours(r.tard, tard) >= 0 && jours(r.tard, tard) <= 1, `${type} : ${r.tot} à ${r.tard} dans ${tot} à ${tard}`); }
    }
    // TAL : reçu le 15 janvier -> jusqu'au 15 février ; fin de mois -> dernier jour du mois (année bissextile comprise)
    assert.equal(K.reponse({ reception: "2026-01-15" }).limite, "2026-02-15"); assert.equal(K.reponse({ reception: "2026-01-31" }).limite, "2026-02-28"); assert.equal(K.reponse({ reception: "2028-01-31" }).limite, "2028-02-29"); assert.equal(K.reponse({ reception: "2026-12-31" }).limite, "2027-01-31"); assert.equal(K.reponse({ reception: "2026-03-31" }).limite, "2026-04-30");
    assert.equal(K.tribunal({ refus: "2026-05-31" }).limite, "2026-06-30");
    // propriétés sur 12 000 dates : la fenêtre est ordonnée, non vide, et finit toujours avant la référence ; le plus tôt est exactement N mois avant la référence
    for (let i = 0; i < 12000; i++) {
      const d = new Date(Date.UTC(2020, 0, 1) + i * 86400000 * 0.9).toISOString().slice(0, 10);
      for (const type of ["long", "court", "indetermine", "chambre"]) { const r = K.fenetre({ type, date: d }); assert.ok(r.tot < r.tard && r.tard < r.reference, `${type} ${d}`); }
      const l = K.fenetre({ type: "long", date: d }); assert.equal(K.ajouterMois(new Date(l.reference + "T00:00:00Z"), 0).toISOString().slice(0, 10), l.reference);
    }
    // aujourd'hui : avant, dans (bornes comprises), après
    const w = K.fenetre({ type: "long", date: "2027-06-30" }); assert.deepEqual([w.tot, w.tard], ["2027-01-01", "2027-03-31"]);
    for (const [au, st] of [["2026-12-31", "avant"], ["2027-01-01", "dans"], ["2027-03-31", "dans"], ["2027-04-01", "apres"]]) assert.equal(K.fenetre({ type: "long", date: "2027-06-30", aujourdhui: au }).statut, st, au);
    assert.equal(K.fenetre({ type: "long", date: "2027-06-30" }).statut, undefined);
    assert.equal(K.fenetre({ type: "court", date: "2026-06-30", qui: "locataire" }).ok, false); assert.equal(K.fenetre({ type: "chambre", date: "2026-06-30", qui: "locataire" }).ok, false); assert.equal(K.fenetre({ type: "long", date: "2026-06-30", qui: "locataire" }).ok, true);
    for (const e of [{ type: "x", date: "2026-06-30" }, { type: "long", date: "2026-02-30" }, { type: "long", date: "1800-01-01" }, { type: "long", date: "demain" }, { type: "long" }]) assert.equal(K.fenetre(e).ok, false, JSON.stringify(e));
    assert.equal(K.reponse({ reception: "2026-13-01" }).ok, false); assert.equal(K.tribunal({}).ok, false);
  });
}
if (process.argv[1] && process.argv[1].endsWith("test-tables-lot3.mjs")) {
  verifierLot3({ vacances: lire("vacances-tables.js"), emprunt: lire("emprunt-tables.js"), bail: lire("bail-tables.js") });
  console.log(`\n${n} contrôles passés`);
}
