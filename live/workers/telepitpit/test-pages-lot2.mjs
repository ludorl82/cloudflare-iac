// Les formulaires des six outils du lot 2, avec un DOM simulé : `node live/workers/telepitpit/test-pages-lot2.mjs`
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ouvrir, sp } from "./dom-simule.mjs";

const d = dirname(fileURLToPath(import.meta.url)), table = (f) => readFileSync(join(d, f), "utf8");
const L26 = /annee: 2026,/.test(table("tal-tables.js")), R26 = /annee: 2026,/.test(table("rqap-tables.js")), AE26 = /annee: 2026,/.test(table("ae-tables.js")), EN26 = /periode: "juillet 2026 à juin 2027"/.test(table("enfants-tables.js"));
let n = 0;
const t = async (nom, f, ok = true) => { if (!ok) return console.log("--  " + nom + " (chiffres de 2026, ignoré pour les tables de cette année)"); await f(); n++; console.log("ok  " + nom); };

await t("/loyer : base, taxes, immobilisations, services, période 2025, erreurs", async () => {
  const p = await ouvrir("/loyer");
  p.envoyer("f", { lo: "950", bl: "2026", sv: "0", ta: "10000", tb: "11000", aa: "0", ab: "0", im: "20000", nl: "4" });
  assert.equal(sp(p.el("v").textContent), "1 014,66 $ par mois"); assert.match(p.texte("t"), /Pourcentage de base \(3,1 %\) sur le loyer.*29,45 \$/); assert.match(p.texte("t"), /Taxes.*14,38 \$/); assert.match(p.texte("t"), /immobilisation.*20,83 \$/);
  p.envoyer("f", { bl: "2025", ta: "0", tb: "0", im: "0", nl: "1" }); assert.match(p.texte("t"), /\(4,5 %\).*42,75 \$/);
  p.envoyer("f", { lo: "1000", bl: "2026", sv: "200" }); assert.match(p.texte("t"), /Services rattachés à la personne \(6,7 %\).*13,40 \$/);
  p.envoyer("f", { sv: "5000" }); assert.match(p.el("err").textContent, /ne peut pas dépasser/); assert.equal(p.el("out").hidden, true);
  p.envoyer("f", { sv: "0", nl: "0" }); assert.match(p.el("err").textContent, /Vérifiez/);
}, L26);
await t("/rqap : régime de base, particulier, semaines parentales, erreurs", async () => {
  const p = await ouvrir("/rqap");
  p.envoyer("f", { rv: "65 000", rg: "base", pa: "naissance", pt: "" }); assert.equal(sp(p.el("v").textContent), "39 062,50 $ en 50 semaines"); assert.match(p.texte("t"), /Maternité \(exclusives\) : 18 semaines à 70 %.*875,00 \$ par semaine/);
  p.envoyer("f", { rg: "particulier", pa: "autre" }); assert.equal(sp(p.el("v").textContent), "26 250,00 $ en 28 semaines");
  p.envoyer("f", { rg: "base", pa: "naissance", pt: "10" }); assert.match(p.texte("t"), /suite : 3 semaines à 55 %/);
  p.envoyer("f", { pt: "99" }); assert.equal(p.el("out").hidden, true); p.envoyer("f", { rv: "1000", pt: "" }); assert.match(p.el("err").textContent, /Vérifiez le revenu/);
}, R26);
await t("/assurance-emploi : annuel, hebdomadaire plafonné, erreurs", async () => {
  const p = await ouvrir("/assurance-emploi");
  p.envoyer("f", { rm: "55 000", pe: "annuel" }); assert.equal(sp(p.el("v").textContent), "582,00 $ par semaine");
  p.envoyer("f", { rm: "1500", pe: "hebdomadaire" }); assert.equal(sp(p.el("v").textContent), "729,00 $ par semaine"); assert.match(p.texte("t"), /plafonnée/); p.envoyer("f", { rm: "abc" }); assert.match(p.el("err").textContent, /Vérifiez/);
}, AE26);
await t("/allocations-enfants : ACE et Allocation famille en direct, erreurs", async () => {
  const p = await ouvrir("/allocations-enfants");
  p.remplir({ rf: "60 000", m6: "2", m7: "0" }); p.el("rf").oninput(); assert.equal(sp(p.el("r1").textContent), "13 376,00 $ par année"); assert.match(sp(p.el("d1").textContent), /1 114,67 \$ par mois/);
  p.remplir({ rf: "125000" }); p.el("rf").oninput(); assert.equal(sp(p.el("r1").textContent), "7 889,28 $ par année");
  p.remplir({ rq: "75 000", cp: "couple", ne: "2", ns: "1", nh: "0" }); p.el("rq").oninput(); assert.equal(sp(p.el("r2").textContent), "5 678,92 $ par année"); assert.match(sp(p.el("d2").textContent), /127,00 \$ de fournitures scolaires/);
  p.remplir({ ns: "5" }); p.el("ns").oninput(); assert.match(sp(p.el("d2").textContent), /dépasse le nombre d'enfants/);
  p.remplir({ m6: "0", m7: "0" }); p.el("m6").oninput(); assert.match(sp(p.el("d1").textContent), /au moins un enfant/);
}, EN26);
await t("/remboursement-maison-neuve : TPS, première habitation, TVQ, erreurs", async () => {
  const p = await ouvrir("/remboursement-maison-neuve");
  p.envoyer("f", { pr: "300 000", va: "", fh: false }); assert.equal(sp(p.el("v").textContent), "5 400,00 $ remboursés"); assert.match(p.texte("t"), /Remboursement partiel de la TVQ.*0,00 \$/);
  p.envoyer("f", { pr: "1250000", fh: true }); assert.equal(sp(p.el("v").textContent), "25 000,00 $ remboursés"); assert.match(p.texte("t"), /première habitation \(TPS\).*25 000,00 \$/);
  p.envoyer("f", { pr: "180000", fh: false }); assert.match(p.texte("t"), /TVQ.*8 977,50 \$/);
  p.envoyer("f", { pr: "0" }); assert.match(p.el("err").textContent, /Vérifiez/);
});
await t("/fuseaux-horaires : conversion, jour suivant, heure avancée, fenêtres, erreurs", async () => {
  const p = await ouvrir("/fuseaux-horaires");
  p.envoyer("f", { da: "2026-11-12", he: "14:00", dp: "montreal", v2: "paris", v3: "tokyo", v4: "", v5: "" });
  assert.equal(sp(p.el("v").textContent), "14:00 à Montréal"); assert.match(p.texte("t"), /Paris, UTC\+1.*20:00 : hors des heures de bureau/); assert.match(p.texte("t"), /Tokyo, UTC\+9.*04:00 \(le lendemain\)/);
  p.envoyer("f", { da: "2026-07-15", he: "09:00", v3: "", }); assert.match(p.texte("t"), /Paris, UTC\+2, heure avancée.*15:00 : heures de bureau/); assert.match(p.texte("t"), /08:00 à 11:30 \(heure de Montréal\)/);
  p.envoyer("f", { da: "2026-03-08", he: "02:30", v2: "londres" }); assert.match(sp(p.el("c").textContent), /n'existe pas/);
  p.envoyer("f", { da: "", he: "10:00" }); assert.match(p.el("err").textContent, /Choisissez/);
});
console.log(`\n${n} contrôles passés`);
