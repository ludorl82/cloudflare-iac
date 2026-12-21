// Les formulaires des outils du lot 3 (vacances et jours fériés, capacité d'emprunt, carte de crédit, chauffage), avec un DOM simulé :
// `node live/workers/telepitpit/test-pages-lot3.mjs`
import assert from "node:assert/strict";
import { ouvrir, sp } from "./dom-simule.mjs";

let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

await t("/vacances-feries : 4 %, 6 %, moins d'un an, férié, liste de l'année, erreurs", async () => {
  const p = await ouvrir("/vacances-feries");
  p.remplir({ sa: "52 000", se: "3plus", mo: "0" }); p.el("sa").oninput();
  assert.equal(sp(p.el("r1").textContent), "3 120,00 $ d'indemnité (6 %)"); assert.match(sp(p.el("d1").textContent), /3 semaines continues.*1 040,00 \$ par semaine/);
  p.remplir({ se: "1a3" }); p.el("se").onchange(); assert.equal(sp(p.el("r1").textContent), "2 080,00 $ d'indemnité (4 %)"); assert.match(sp(p.el("d1").textContent), /2 semaines continues/);
  p.remplir({ se: "moins1", mo: "7" }); p.el("mo").oninput(); assert.match(sp(p.el("d1").textContent), /7 jours de vacances/);
  p.remplir({ mo: "12" }); p.el("mo").oninput(); assert.match(sp(p.el("d1").textContent), /entier de 0 à 11/); assert.equal(p.el("r1").textContent, "");
  p.remplir({ s4: "3 200" }); p.el("s4").oninput(); assert.equal(sp(p.el("r2").textContent), "160,00 $ pour un jour férié"); assert.match(sp(p.el("d2").textContent), /1\/20 de 3 200,00 \$/);
  p.remplir({ an: "2026" }); p.el("an").oninput();
  const l = p.texte("lt"); assert.match(l, /Jour de l'An.*jeudi 1 janvier 2026/); assert.match(l, /Vendredi saint : vendredi 3 avril ; lundi de Pâques : lundi 6 avril/); assert.match(l, /patriotes.*lundi 18 mai/); assert.match(l, /Noël.*vendredi 25 décembre/);
  p.remplir({ an: "1800" }); p.el("an").oninput(); assert.equal(p.el("lt").children.length, 0);
});
await t("/capacite-emprunt : ABD qui limite, prime ajoutée au prêt, grosse mise de fonds sans prime, ratios dépassés, erreurs", async () => {
  const p = await ouvrir("/capacite-emprunt");
  p.envoyer("f", { rv: "120 000", de: "400", mi: "60 000", tx: "4,5", am: "25", ta: "3600", ch: "100", co: "0" });
  assert.equal(sp(p.el("v").textContent), "Prix d'achat jusqu'à 567 000,00 $"); assert.match(p.texte("t"), /Taux de qualification.*6,5 %/); assert.match(p.texte("t"), /Paiement hypothécaire maximal \(ABD : 39 %\).*3 500,00 \$ par mois/);
  assert.match(p.texte("t"), /Prime d'assurance \(3,1 %\).*15 710,80 \$/); assert.match(p.texte("t"), /ABD \/ ATD au taux de qualification.*39 % \/ 43 %/); assert.equal(p.el("lien").hidden, false); assert.match(p.el("lien-a").href, /^\/hypotheque\?montant=522511&taux=4\.5&amortissement=25&frequence=mensuelle$/);
  p.envoyer("f", { mi: "200 000" }); assert.equal(sp(p.el("v").textContent), "Prix d'achat jusqu'à 723 000,00 $"); assert.doesNotMatch(p.texte("t"), /Prime d'assurance/);
  p.envoyer("f", { rv: "40 000", de: "1500", mi: "10 000" }); assert.match(sp(p.el("v").textContent), /Aucune marge/); assert.equal(p.el("lien").hidden, true);
  p.envoyer("f", { rv: "0" }); assert.match(p.el("err").textContent, /Vérifiez/); p.envoyer("f", { rv: "120 000", am: "3" }); assert.match(p.el("err").textContent, /Vérifiez/);
});
await t("/carte-de-credit : minimum seul, paiement fixe, jamais remboursé, erreurs", async () => {
  const p = await ouvrir("/carte-de-credit");
  p.envoyer("f", { so: "5 000", tx: "19,99", pf: "", pc: "3", pl: "10" }); assert.equal(sp(p.el("v").textContent), "20 ans et 11 mois pour tout rembourser"); assert.match(p.texte("t"), /Paiement minimum \(3 % ou 10,00 \$ au moins\).*5 983,91 \$ d'intérêts/);
  p.envoyer("f", { pf: "200" }); assert.equal(sp(p.el("v").textContent), "2 ans et 9 mois pour tout rembourser"); assert.match(sp(p.el("c").textContent), /1 521,02 \$.*5 983,91 \$/);
  p.envoyer("f", { pf: "80" }); assert.equal(sp(p.el("v").textContent), "Jamais remboursé à ce rythme"); assert.match(p.texte("t"), /intérêt mensuel de 83,29 \$/);
  p.envoyer("f", { so: "0" }); assert.match(p.el("err").textContent, /Vérifiez/); p.envoyer("f", { so: "5000", tx: "150" }); assert.match(p.el("err").textContent, /Vérifiez/);
});
await t("/chauffage : économie, amortissement, thermopompe moins chère ou non, erreurs", async () => {
  const p = await ouvrir("/chauffage");
  p.envoyer("f", { ch: "12 000", au: "6 000", cp: "2,5", pa: "80", in: "4 000", tx: true });
  assert.equal(sp(p.el("v").textContent), "627,26 $ d'économie par année"); assert.match(p.texte("t"), /Plinthes seulement.*1 134,13 \$ par année \(12 000 kWh\)/); assert.match(p.texte("t"), /Années pour l'amortir.*6,4 ans/);
  p.envoyer("f", { cp: "1", pa: "100", in: "0" }); assert.match(sp(p.el("v").textContent), /^0,00 \$ d'économie/);
  p.envoyer("f", { cp: "0,5" }); assert.match(p.el("err").textContent, /Vérifiez/); p.envoyer("f", { cp: "2,5", ch: "0" }); assert.match(p.el("err").textContent, /Vérifiez/);
});
console.log(`\n${n} contrôles passés`);
