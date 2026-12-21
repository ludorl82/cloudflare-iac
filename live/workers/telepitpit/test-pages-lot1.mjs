// Les formulaires des six outils du lot 1, avec un DOM simulé : `node live/workers/telepitpit/test-pages-lot1.mjs`
// On exécute le <script> de chaque page comme le navigateur, on remplit les champs, on soumet, on lit l'affichage.
import assert from "node:assert/strict";
import { ouvrir, sp } from "./dom-simule.mjs";

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// Chiffres de 2026 : ignorés quand la mise à jour annuelle a fait passer la table à une autre année.
const table = (f) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), f), "utf8");
const B26 = /\n    2026: \{/.test(table("bienvenue-tables.js")) && /\n    2027: \{\n      seuils: \[64400, 322600\],\n      indexation/.test(table("bienvenue-tables.js")), G26 = /annee: 2026,/.test(table("garde-tables.js")), E26 = /entreEnVigueur: "2026-04-01"/.test(table("tarif-electricite.js"));
let n = 0;
const t = async (nom, f, ok = true) => { if (!ok) return console.log("--  " + nom + " (chiffres de 2026, ignoré pour les tables de cette année)"); await f(); n++; console.log("ok  " + nom); };

await t("/taxe-de-bienvenue : Montréal 450 000 $, tranches de base, première habitation, erreurs", async () => {
  const p = await ouvrir("/taxe-de-bienvenue");
  p.envoyer("f", { pr: "450 000", vi: "montreal", an: "2026", fh: false });
  assert.equal(sp(p.el("v").textContent), "4 860,50 $"); assert.equal(p.el("out").hidden, false); assert.match(p.texte("t"), /1 % de 252 100,00 \$.*2 521,00 \$/); assert.match(p.texte("t"), /Taux moyen.*1,08 %/);
  p.envoyer("f", { pr: "6000", vi: "autre", fh: true });
  assert.equal(sp(p.el("v").textContent), "30,00 $"); assert.match(p.texte("t"), /Crédit d'impôt, première habitation.*30,00 \$/); assert.match(p.texte("t"), /Coût net.*0,00 \$/);
  p.envoyer("f", { pr: "300000", va: "450000", vi: "autre", fh: false }); assert.match(p.texte("t"), /Base d'imposition.*450 000,00 \$/);
  p.envoyer("f", { pr: "abc" }); assert.equal(p.el("out").hidden, true); assert.match(p.el("err").textContent, /Vérifiez le prix/);
  p.envoyer("f", { pr: "100000", vi: "montreal", an: "2027" }); assert.match(p.el("err").textContent, /pas encore publiée/);
  p.envoyer("f", { pr: "100 000,5", va: "", an: "2026", vi: "autre" }); assert.equal(p.el("out").hidden, false, "espaces et virgule décimale acceptés"); assert.equal(p.el("err").textContent, "");
}, B26);
await t("/voiture-electrique : économie, amortissement, erreurs", async () => {
  const p = await ouvrir("/voiture-electrique");
  p.envoyer("f", { km: "15000", l: "8,5", pl: "1,75", k: "18", c: "10", tx: true, sc: "10000" });
  assert.match(sp(p.el("v").textContent), /^1 920,82 \$ d'économie par année$/); assert.match(p.texte("t"), /Électrique : au 100 km.*2,07 \$/); assert.match(p.texte("t"), /Années pour l'amortir.*5,2 ans/);
  p.envoyer("f", { c: "100", sc: "" }); assert.match(sp(p.el("v").textContent), /de plus par année avec l'électrique/);
  p.envoyer("f", { l: "0" }); assert.match(p.el("err").textContent, /Vérifiez/);
  assert.match(p.html, /id="c"[^>]*value="7,065"/, "le prix de l'électricité est prérempli avec la tranche 1 du tarif D");
}, E26);
await t("/frais-de-garde : crédit, comparaison avec le CPE, erreurs", async () => {
  const p = await ouvrir("/frais-de-garde");
  p.envoyer("f", { rv: "85 000", n1: "1", n2: "0", fr: "9000", jo: "260" });
  assert.match(sp(p.el("v").textContent), /^Le CPE coûte 191,00 \$ de moins par année$/); assert.match(p.texte("t"), /Taux du crédit pour ce revenu.*70 %/); assert.match(p.texte("t"), /Crédit d'impôt du Québec.*6 300,00 \$/);
  p.envoyer("f", { rv: "30 000", fr: "2000" }); assert.match(sp(p.el("v").textContent), /service non subventionné coûte/);
  p.envoyer("f", { n1: "0", n2: "0" }); assert.match(p.el("err").textContent, /au moins un/);
  p.envoyer("f", { n1: "1,5" }); assert.equal(p.el("out").hidden, true);
  assert.match(p.texte("pl"), /12 525,00 \$ pour un enfant de moins de 7 ans/);
}, G26);
await t("/celi : droits du CELI, excédent, CELIAPP, erreurs", async () => {
  const p = await ouvrir("/celi");
  p.remplir({ na: "1990", ar: "", co: "50000", ra: "5000", rc: "0", an: "2026" }); p.el("f-celi").onsubmit({ preventDefault() {} });
  assert.match(p.texte("o1"), /Droits disponibles : 64 000,00 \$/); assert.match(p.texte("o1"), /109 000,00 \$ de droits cumulés depuis 2009/);
  p.remplir({ ar: "2015", co: "120000", ra: "0" }); p.el("f-celi").onsubmit({ preventDefault() {} }); assert.match(p.texte("o1"), /Excédent : 42 000,00 \$/); assert.match(p.texte("o1"), /1 % par mois/);
  p.remplir({ co: "100000", rc: "4000" }); p.el("f-celi").onsubmit({ preventDefault() {} }); assert.match(p.texte("o1"), /Au 1er janvier prochain/);
  p.remplir({ na: "2100" }); p.el("f-celi").onsubmit({ preventDefault() {} }); assert.match(p.texte("o1"), /Vérifiez/);
  p.remplir({ oa: "2024", cc: "8000", aa: "2026" }); p.el("f-celiapp").onsubmit({ preventDefault() {} }); assert.match(p.texte("o2"), /Droits disponibles cette année : 16 000,00 \$/); assert.match(p.texte("o2"), /32 000,00 \$ avant le plafond à vie/);
  p.remplir({ oa: "2020" }); p.el("f-celiapp").onsubmit({ preventDefault() {} }); assert.match(p.texte("o2"), /Vérifiez|Impossible/);
});
await t("/partage-facture : lignes, virements minimaux, retrait, erreurs", async () => {
  const p = await ouvrir("/partage-facture"), G = p.el("g");
  assert.equal(G.children.length, 3);
  const champs = (i) => G.children[i].querySelectorAll("input");
  const saisir = (i, nom, paye, parts = "1") => { const c = champs(i); c[0].value = nom; c[1].value = paye; c[2].value = parts; };
  saisir(0, "Alex", "120"); saisir(1, "Sam", ""); saisir(2, "Camille", "0");
  p.el("f").onsubmit({ preventDefault() {} });
  assert.match(sp(p.el("v").textContent), /^2 virements pour tout régler$/); assert.match(p.texte("t"), /Sam → Alex : 40,00 \$/); assert.match(p.texte("t"), /Camille → Alex : 40,00 \$/);
  p.el("add").onclick(); assert.equal(G.children.length, 4); saisir(3, "Robin", "40"); p.el("f").onsubmit({ preventDefault() {} });
  assert.match(p.texte("c"), /Total des dépenses : 160,00 \$/); assert.match(sp(p.el("v").textContent), /virements? pour tout régler/);
  saisir(0, "Alex", "-5"); p.el("f").onsubmit({ preventDefault() {} }); assert.match(p.el("err").textContent, /Vérifiez/);
  saisir(0, "Alex", "0"); saisir(1, "Sam", "0"); saisir(2, "Camille", "0"); saisir(3, "Robin", "0"); p.el("f").onsubmit({ preventDefault() {} }); assert.match(p.el("err").textContent, /rien payé/);
  for (let i = 0; i < 20; i++) p.el("add").onclick(); assert.equal(G.children.length, 16, "au plus 16 personnes");
  assert.doesNotMatch(p.html, /<input[^>]*\bname="|<form[^>]*method="get"/, "aucun champ n'est envoyé au serveur : pas de version par adresse");
});
await t("/calcul-de-dates : âge, jours entre deux dates, date plus ou moins, erreurs", async () => {
  const p = await ouvrir("/calcul-de-dates");
  p.remplir({ nn: "1990-05-15", au: "2026-11-12" }); p.el("nn").oninput();
  assert.equal(sp(p.el("r1").textContent), "36 ans, 5 mois et 28 jours"); assert.match(sp(p.el("d1").textContent), /13 330 jours.*mardi.*15 mai 2027.*dans 184 jours/);
  p.remplir({ e1: "2026-01-01", e2: "2026-12-31" }); p.el("e1").oninput(); assert.equal(sp(p.el("r2").textContent), "364 jours"); assert.match(sp(p.el("d2").textContent), /52 semaines/);
  p.remplir({ e1: "2026-12-31", e2: "2026-01-01" }); p.el("e1").oninput(); assert.match(sp(p.el("d2").textContent), /ordre inverse/);
  p.remplir({ p0: "2026-01-31", pn: "1", pu: "mois" }); p.el("p0").oninput(); assert.match(sp(p.el("r3").textContent), /28 février 2026/);
  p.remplir({ pn: "-90", pu: "jours", p0: "2026-11-12" }); p.el("pn").oninput(); assert.match(sp(p.el("r3").textContent), /14 août 2026/);
  p.remplir({ pn: "1,5" }); p.el("pn").oninput(); assert.equal(p.el("r3").textContent, "");
  p.remplir({ nn: "2030-01-01", au: "2026-01-01" }); p.el("nn").oninput(); assert.match(sp(p.el("d1").textContent), /après la date de référence/);
});
console.log(`\n${n} contrôles passés`);
