// Les formulaires des outils du lot 3 (suite) : intérêts composés, température ressentie, délais d'un bail, avec un DOM simulé :
// `node live/workers/telepitpit/test-pages-lot3b.mjs`
import assert from "node:assert/strict";
import { ouvrir, sp } from "./dom-simule.mjs";

let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };
const go = (p, ids) => { for (const k of ids) (p.el(k).oninput || p.el(k).onchange)(); };

await t("/interets-composes : valeur future, versement requis, durée, erreurs", async () => {
  const p = await ouvrir("/interets-composes");
  p.remplir({ ca: "10 000", vs: "200", fv: "12", tx: "5", an: "20", cm: "12", inf: "0" }); go(p, ["ca"]);
  assert.equal(sp(p.el("r1").textContent), "109 333,14 $"); assert.match(sp(p.el("d1").textContent), /58 000,00 \$ et gagné 51 333,14 \$ d'intérêts/); assert.equal(p.el("t1").children.length, 20);
  p.remplir({ inf: "2" }); go(p, ["inf"]); assert.match(sp(p.el("d1").textContent), /73 578,07 \$/);
  p.remplir({ ob: "100 000", cb: "0", fb: "12", tb: "5", ab: "20", mb: "12" }); go(p, ["ob"]);
  assert.match(sp(p.el("r2").textContent), /^243,29 \$ chaque mois$/); assert.match(sp(p.el("d2").textContent), /2 919,47 \$ par année.*58 389,38 \$ versés.*41 610,62 \$/);
  p.remplir({ cb: "200 000" }); go(p, ["cb"]); assert.match(sp(p.el("r2").textContent), /Déjà atteint/);
  p.remplir({ oc: "100 000", cc: "5 000", vc: "300", fc: "12", tc: "5", mc: "12" }); go(p, ["oc"]);
  assert.equal(sp(p.el("r3").textContent), "16 ans et 2 mois"); assert.match(sp(p.el("d3").textContent), /194 versements.*63 200,00 \$/);
  p.remplir({ vc: "0", cc: "0" }); go(p, ["vc"]); assert.equal(sp(p.el("r3").textContent), "Jamais à ce rythme");
  p.remplir({ an: "0" }); go(p, ["an"]); assert.equal(p.el("r1").textContent, ""); assert.match(sp(p.el("d1").textContent), /1 à 80 années/);
});
await t("/temperature-ressentie : facteur éolien, humidex, humidité ou point de rosée, erreurs", async () => {
  const p = await ouvrir("/temperature-ressentie");
  p.remplir({ te: "-20", ve: "30" }); go(p, ["te"]); assert.equal(sp(p.el("r1").textContent), "Ça se ressent comme −33 (facteur éolien)"); assert.match(sp(p.el("d1").textContent), /risque élevé.*10 à 30 minutes/);
  p.remplir({ te: "-5", ve: "3" }); go(p, ["te"]); assert.match(sp(p.el("r1").textContent), /−6/); assert.match(sp(p.el("d1").textContent), /risque faible/);
  p.remplir({ te: "5", ve: "20" }); go(p, ["te"]); assert.equal(p.el("r1").textContent, ""); assert.match(sp(p.el("d1").textContent), /0 °C ou moins/);
  p.remplir({ tc: "30", hr: "", pr: "15" }); go(p, ["tc"]); assert.equal(sp(p.el("r2").textContent), "Ça se ressent comme 34 (humidex)"); assert.match(sp(p.el("d2").textContent), /Point de rosée 15 °C.*un certain inconfort/);
  p.remplir({ tc: "30", hr: "60", pr: "" }); go(p, ["tc"]); assert.equal(sp(p.el("r2").textContent), "Ça se ressent comme 39 (humidex)"); assert.match(sp(p.el("d2").textContent), /Point de rosée 21,4 °C/);
  p.remplir({ tc: "15", hr: "80", pr: "" }); go(p, ["tc"]); assert.match(sp(p.el("d2").textContent), /n'affiche pas d'humidex/);
  p.remplir({ tc: "20", hr: "", pr: "25" }); go(p, ["tc"]); assert.match(sp(p.el("d2").textContent), /ne peut pas dépasser/);
});
await t("/delais-bail : fenêtre de l'avis (3 types et chambre), statut d'aujourd'hui, réponse, Tribunal, locataire, erreurs", async () => {
  const p = await ouvrir("/delais-bail");
  p.remplir({ qu: "locateur", ty: "long", da: "2027-06-30", au: "2027-02-10" }); go(p, ["da"]);
  assert.match(sp(p.el("r1").textContent), /^Du 1 janvier 2027 au 31 mars 2027$/); assert.match(sp(p.el("d1").textContent), /bail de 12 mois ou plus\) doit être donné de 3 à 6 mois avant la fin du bail\. Aujourd'hui, la période est ouverte : il reste 50 jour/);
  p.remplir({ au: "2027-04-02" }); go(p, ["au"]); assert.match(sp(p.el("d1").textContent), /La période est passée depuis 2 jour/);
  p.remplir({ au: "2026-12-20" }); go(p, ["au"]); assert.match(sp(p.el("d1").textContent), /pas encore ouverte : elle commence dans 12 jour/);
  p.remplir({ ty: "court", da: "2026-11-30", au: "" }); go(p, ["ty"]); assert.match(sp(p.el("r1").textContent), /^Du 1 octobre 2026 au 31 octobre 2026$/);
  p.remplir({ ty: "chambre", da: "2026-12-31" }); go(p, ["ty"]); assert.match(sp(p.el("r1").textContent), /12 décembre.*21 décembre 2026/); assert.match(sp(p.el("d1").textContent), /10 à 20 jours/);
  p.remplir({ qu: "locataire", ty: "long", da: "2027-06-30" }); go(p, ["qu"]); assert.match(sp(p.el("d1").textContent), /L'avis de non-reconduction du locataire/);
  p.remplir({ ty: "court" }); go(p, ["ty"]); assert.equal(p.el("r1").textContent, ""); assert.match(sp(p.el("d1").textContent), /Éducaloi/);
  p.remplir({ re: "2026-01-15", rf: "2026-01-31" }); go(p, ["re"]);
  assert.match(sp(p.el("r2").textContent), /dimanche 15 février 2026/); assert.match(sp(p.el("r3").textContent), /samedi 28 février 2026/);
  p.remplir({ da: "" }); go(p, ["da"]); assert.equal(p.el("r1").textContent, "");
});
console.log(`\n${n} contrôles passés`);
