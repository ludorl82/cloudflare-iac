// Tests des calculs de tu.pitonnes.ca : `node live/workers/telepitpit/test.mjs`
// Assemble le Worker comme Terraform (concaténation), récupère chaque page par fetch(),
// en extrait le <script> et exerce l'objet K des fonctions de calcul, sans DOM.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { source } from "./assemble.mjs";

const dir = mkdtempSync(join(tmpdir(), "telepitpit-"));
const file = join(dir, "worker.mjs");
writeFileSync(file, source());
const worker = (await import(pathToFileURL(file).href)).default;

const get = async (path) => worker.fetch(new Request("https://tu.pitonnes.ca" + path));
async function K(path) {
  const html = await (await get(path)).text();
  const m = html.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(m, `${path} : pas de script`);
  delete globalThis.K;
  new Function(m[1])();
  return globalThis.K;
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg} : ${a} ≠ ${b}`);
let n = 0;
const t = (name, f) => { f(); n++; console.log("ok  " + name); };
// Cas dont les chiffres attendus sont ceux de 2026 (calculés à la main) : ignorés quand les tables passent à une autre année
// (la mise à jour annuelle, maj/). Les propriétés valables pour toute année sont dans test-tables.mjs.
const t26 = (ok, name, f) => (ok ? t(name, f) : console.log("--  " + name + " (chiffres de 2026, ignoré pour les tables de cette année)"));

// --- Pages : statut, title, description, canonical, CSP, aucun appel réseau ---
const PATHS = ["/", "/imc", "/pige-de-noel", "/taxes", "/pourboire", "/jours-ouvrables", "/cuisine", "/hypotheque", "/impots", "/salaire-net", "/electricite", "/trajet", "/peinture", "/mot-de-passe", "/reer", "/prix-unitaire", "/conversions", "/pourcentage", "/code-qr", "/taux-horaire", "/pret-auto", "/feuille-de-temps", "/compteur-de-mots", "/taxe-de-bienvenue", "/voiture-electrique", "/frais-de-garde", "/celi", "/partage-facture", "/calcul-de-dates", "/loyer", "/rqap", "/assurance-emploi", "/allocations-enfants", "/remboursement-maison-neuve", "/fuseaux-horaires", "/vacances-feries", "/capacite-emprunt", "/carte-de-credit", "/chauffage", "/interets-composes", "/temperature-ressentie", "/delais-bail"];
for (const p of PATHS) {
  const r = await get(p), h = await r.text();
  assert.equal(r.status, 200, p);
  assert.match(h, /<title>[^<]{5,}<\/title>/, p);
  assert.match(h, /<meta name="description" content="[^"]{30,}">/, p);
  assert.match(h, /<link rel="canonical" href="https:\/\/tu\.pitonnes\.ca/, p);
  assert.match(r.headers.get("content-security-policy"), /connect-src 'none'/, p);
  assert.doesNotMatch(h, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(|<script[^>]+src=|<img|<iframe|googletagmanager|analytics/i, p + " : appel réseau ou traceur");
  n++;
}
console.log(`ok  ${PATHS.length} pages (statut, title, description, canonical, CSP, pas de réseau)`);
const home = await (await get("/")).text();
for (const p of PATHS.slice(1)) assert.ok(home.includes(`href="${p}"`), "vitrine sans lien vers " + p);
const sm = await (await get("/sitemap.xml")).text();
for (const p of PATHS) assert.ok(sm.includes(`<loc>https://tu.pitonnes.ca${p === "/" ? "/" : p}</loc>`), "sitemap sans " + p);
assert.equal((await get("/nexistepas")).status, 404);
n += 2;

// --- /taxes ---
{
  const k = await K("/taxes");
  t("taxes : 100 $ + taxes = 5,00 + 9,98 = 114,98", () => assert.deepEqual(k.taxes(10000, "add", true, true), { prix: 10000, tps: 500, tvq: 998, total: 11498 }));
  t("taxes : 114,98 $ taxes comprises -> 100,00", () => assert.deepEqual(k.taxes(11498, "rem", true, true), { prix: 10000, tps: 500, tvq: 998, total: 11498 }));
  t("taxes : 50 $ -> 2,50 + 4,99 = 57,49", () => assert.deepEqual(k.taxes(5000, "add", true, true), { prix: 5000, tps: 250, tvq: 499, total: 5749 }));
  t("taxes : TPS seulement", () => assert.deepEqual(k.taxes(10000, "add", true, false), { prix: 10000, tps: 500, tvq: 0, total: 10500 }));
  t("taxes : aller-retour sur 1 000 montants", () => { for (let c = 1; c <= 100000; c += 97) { const a = k.taxes(c, "add", true, true), b = k.taxes(a.total, "rem", true, true); assert.ok(Math.abs(b.prix - c) <= 1, c); assert.equal(b.prix + b.tps + b.tvq, a.total); } });
}
// --- /pourboire ---
{
  const k = await K("/pourboire");
  t("pourboire : 80 $ avant taxes, 15 % avant taxes, 2 personnes", () => { const r = k.tip(8000, "avant", "avant", 15, 2); assert.equal(r.tps, 400); assert.equal(r.tvq, 798); assert.equal(r.total, 9198); assert.equal(r.pourboire, 1200); assert.equal(r.grand, 10398); assert.equal(r.part, 5199); });
  t("pourboire : 15 % après taxes = 13,80 $", () => assert.equal(k.tip(8000, "avant", "apres", 15, 1).pourboire, 1380));
  t("pourboire : montant taxes comprises 91,98 $ -> avant taxes 80,00 $", () => { const r = k.tip(9198, "total", "avant", 15, 1); assert.equal(r.avant, 8000); assert.equal(r.pourboire, 1200); });
  t("pourboire : 0 %", () => assert.equal(k.tip(5000, "avant", "avant", 0, 3).pourboire, 0));
}
// --- /jours-ouvrables ---
{
  const k = await K("/jours-ouvrables");
  t("Pâques 2024-2026 et 2038", () => { assert.equal(k.easter(2024), "2024-03-31"); assert.equal(k.easter(2025), "2025-04-20"); assert.equal(k.easter(2026), "2026-04-05"); assert.equal(k.easter(2038), "2038-04-25"); assert.equal(k.easter(2000), "2000-04-23"); });
  t("fériés du Québec 2026", () => assert.deepEqual(k.holidays(2026, "vendredi").map((x) => x[0]), ["2026-01-01", "2026-04-03", "2026-05-18", "2026-06-24", "2026-07-01", "2026-09-07", "2026-10-12", "2026-12-25"]));
  t("fériés 2026 : lundi de Pâques", () => assert.equal(k.holidays(2026, "lundi")[1][0], "2026-04-06"));
  t("Patriotes : lundi avant le 25 mai (2025 -> 19 mai ; 2026 -> 18 mai ; 2027 -> 24 mai)", () => { const f = (y) => k.holidays(y, "lundi")[2][0]; assert.equal(f(2025), "2025-05-19"); assert.equal(f(2026), "2026-05-18"); assert.equal(f(2027), "2027-05-24"); });
  t("1er juillet un dimanche -> 2 juillet (2018) ; un samedi reste le 1er (2023)", () => { assert.equal(k.holidays(2018, "lundi")[4][0], "2018-07-02"); assert.equal(k.holidays(2023, "lundi")[4][0], "2023-07-01"); });
  t("Fête nationale un dimanche -> 25 juin (2018, 2029) ; sinon le 24", () => { const f = (y) => k.holidays(y, "lundi")[3][0]; assert.equal(f(2018), "2018-06-25"); assert.equal(f(2029), "2029-06-25"); assert.equal(f(2026), "2026-06-24"); assert.equal(f(2027), "2027-06-24"); });
  t("semaine pleine du 5 au 9 janvier 2026 = 5", () => assert.equal(k.count("2026-01-05", "2026-01-09", true, true, "vendredi").jours, 5));
  t("année 2026 entière = 261 - 8 = 253", () => assert.equal(k.count("2026-01-01", "2026-12-31", true, true, "vendredi").jours, 253));
  t("début et fin exclus", () => assert.equal(k.count("2026-01-05", "2026-01-09", false, false, "vendredi").jours, 3));
  t("même jour (mardi) = 1", () => assert.equal(k.count("2026-03-03", "2026-03-03", true, true, "vendredi").jours, 1));
  t("fin de semaine seulement = 0", () => assert.equal(k.count("2026-03-07", "2026-03-08", true, true, "vendredi").jours, 0));
}
// --- /cuisine ---
{
  const k = await K("/cuisine");
  t("tasse canadienne = 250 ml, américaine = 236,588 ml", () => { near(k.vol(1, "tasse", "ca"), 250, 1e-9, "ca"); near(k.vol(1, "tasse", "us"), 236.5882365, 1e-6, "us"); });
  t("1 c. à soupe = 3 c. à thé = 15 ml", () => { near(k.vol(1, "c. à soupe", "ca"), 15, 1e-9, "cas"); near(k.tovol(15, "c. à thé", "ca"), 3, 1e-9, "cat"); });
  t("1 lb = 453,59 g ; 1 oz = 28,35 g", () => { near(k.poids(1, "lb"), 453.59237, 1e-6, "lb"); near(k.poids(1, "oz"), 28.349523125, 1e-9, "oz"); });
  t("°C/°F : 0 -> 32, 100 -> 212, 350 °F -> 176,7 °C, -40 égaux", () => { near(k.c2f(0), 32, 1e-9, "0"); near(k.c2f(100), 212, 1e-9, "100"); near(k.f2c(350), 176.667, 1e-3, "350"); near(k.c2f(-40), -40, 1e-9, "-40"); });
  const i = (nom) => k.ING.findIndex((x) => x[0] === nom);
  t("1 tasse américaine de farine = 120 g ; de sucre = 198 g", () => { near(k.cupToG(i("Farine tout usage"), 1, "tasse", "us"), 120, 1e-6, "farine"); near(k.cupToG(i("Sucre granulé"), 1, "tasse", "us"), 198, 1e-6, "sucre"); });
  t("1 tasse canadienne de farine = 126,8 g ; aller-retour g -> tasse", () => { const f = i("Farine tout usage"); near(k.cupToG(f, 1, "tasse", "ca"), 120 * 250 / 236.5882365, 1e-6, "ca"); near(k.gToCup(f, k.cupToG(f, 2, "tasse", "ca"), "ca"), 2, 1e-9, "aller-retour"); });
  t("l'eau pèse environ 1 g/ml (±3 %)", () => {near(k.gPerMl(i("Eau (1 g/ml par définition)")), 1, 1e-9, "eau"); k.ING.forEach((x, j) => { const d = k.gPerMl(j); assert.ok(d > 0.3 && d < 1.5, x[0] + " densité " + d); }); });
}
// --- /hypotheque ---
{
  const k = await K("/hypotheque");
  t("300 000 $, 5 %, 25 ans, mensuel, fixe (semestriel) ≈ 1 744,81 (vérifié à la main : 1 237,17 ÷ 0,70906)", () => { const r = k.pay(300000, 5, 25, "12", "fixe"); near(r.paiement, 1744.81, 0.01, "paiement"); });
  t("composition semestrielle : taux mensuel équivalent de 5 % = 0,41239 %", () => near(Math.pow(1.025, 1 / 6) - 1, 0.0041239, 1e-7, "i"));
  t("fixe < variable au même taux nominal (composition semestrielle)", () => assert.ok(k.pay(300000, 5, 25, "12", "fixe").paiement < k.pay(300000, 5, 25, "12", "var").paiement));
  t("variable 5 %, 25 ans, mensuel : formule classique ≈ 1 753,77", () => near(k.pay(300000, 5, 25, "12", "var").paiement, 1753.77, 0.01, "var"));
  t("taux 0 % : capital / nombre de paiements", () => near(k.pay(120000, 0, 20, "12", "fixe").paiement, 500, 1e-9, "0 %"));
  t("accéléré aux 2 semaines = mensuel / 2 et raccourcit l'amortissement", () => { const m = k.pay(300000, 5, 25, "12", "fixe"), a = k.pay(300000, 5, 25, "26a", "fixe"); near(a.paiement, m.paiement / 2, 1e-9, "acc"); assert.ok(a.annees < 25 && a.annees > 20); });
  t("intérêts = total - capital", () => { const r = k.pay(200000, 4, 30, "26", "fixe"); near(r.interets, r.total - 200000, 1e-6, "int"); });
}
// --- /impots et /salaire-net (mêmes tables) ---
for (const path of ["/impots", "/salaire-net"]) {
  const k = await K(path), A26 = k.T.annee === 2026;
  t(`${path} : brackets et BPA`, () => { near(k.brackets([[0, 0.1], [100, 0.2]], 150), 20, 1e-9, "brackets"); near(k.bpaFed(100000), 16452, 1e-9, "bpa"); near(k.bpaFed(300000), 14829, 1e-9, "bpa min"); near(k.bpaFed((181440 + 258482) / 2), (16452 + 14829) / 2, 1e-6, "bpa mi"); });
  t26(A26, `${path} : fédéral sur 100 000 $ (hors QC) = 14 392,73 $`, () => near(k.fed("ON", 100000), 14392.725, 0.01, "fed"));
  t26(A26, `${path} : Ontario sur 100 000 $ = 6 377,83 $ (surtaxe incluse ; recalculé à la main)`, () => near(k.prov("ON", 100000), 6377.83, 0.01, "on"));
  t26(A26, `${path} : Québec sur 100 000 $ = 13 629,47 $ ; fédéral après abattement 12 017,70 $`, () => { near(k.prov("QC", 100000), 13629.47, 0.01, "qc"); near(k.fed("QC", 100000), 14392.725 * 0.835, 0.01, "abat"); });
  t(`${path} : revenu sous le montant personnel = 0 $ partout`, () => { for (const p of Object.keys(k.T.provinces)) near(k.total(p, 10000), 0, 1e-9, p); });
  t(`${path} : impôt croissant et taux marginal plausible`, () => { for (const p of Object.keys(k.T.provinces)) { let prev = -1; for (let x = 0; x <= 400000; x += 5000) { const v = k.total(p, x); assert.ok(v >= prev - 1e-9, `${p} ${x}`); prev = v; } const m = k.calc(p, 90000).marginal; assert.ok(m > 0.15 && m < 0.55, `${p} marginal ${m}`); } });
  t26(A26, `${path} : cotisations (RPC, AE, RRQ, RQAP, maximums officiels)`, () => {
    const on = k.cotis("ON", 100000, {}), qc = k.cotis("QC", 100000, {});
    near(on.regime, 4230.45 + 416, 0.01, "rpc max + rpc2 max"); near(on.ae, 1123.07, 0.01, "ae"); near(qc.regime, 4479.3 + 416, 0.01, "rrq max"); near(qc.ae, 895.7, 0.01, "ae qc"); near(k.cotis("QC", 120000, {}).rqap, 442.9, 0.01, "rqap max"); near(qc.rqap, 430, 0.01, "rqap 100k");
    near(k.cotis("ON", 50000, {}).regime, (50000 - 3500) * 0.0595, 0.01, "rpc 50k"); assert.equal(k.cotis("ON", 3000, {}).regime, 0); assert.equal(k.cotis("ON", 50000, {}).rqap, 0); });
  t(`${path} : le Québec est cohérent avec la somme fédéral + provincial`, () => { const r = k.calc("QC", 80000); near(r.total, r.federal + r.provincial, 1e-9, "somme"); near(r.moyen, r.total / 80000, 1e-12, "moyen"); });
}
// --- /electricite ---
{
  const k = await K("/electricite"), E26 = k.D.entreEnVigueur === "2026-04-01";
  t26(E26, "tarif D 2026 : 46,154 ¢/jour, 7,065 ¢ / 11,142 ¢ le kWh, seuil 40 kWh/jour", () => { assert.equal(k.D.tranche1, 7.065); assert.equal(k.D.tranche2, 11.142); assert.equal(k.D.fraisAccesParJour, 46.154); assert.equal(k.D.seuilKwhParJour, 40); });
  t26(E26, "grille-appareil : 1 500 W, 3 h/jour = 4,5 kWh/jour ≈ 0,32 $/jour (tranche 1)", () => { const r = k.cout(1500, 3, 1, 7.065, false); near(r.kwhJour, 4.5, 1e-9, "kwh"); near(r.jour, 0.317925, 1e-6, "jour"); near(r.an, 116.04, 0.01, "an"); });
  t("avec taxes ×1,14975, deux appareils ×2", () => { const a = k.cout(100, 10, 1, 10, false), b = k.cout(100, 10, 2, 10, true); near(b.jour, a.jour * 2 * 1.14975, 1e-9, "taxes"); });
}
// --- /trajet ---
{
  const k = await K("/trajet");
  t("250 km, 8,5 L/100 km, 1,75 $/L = 37,19 $ ; 4 personnes = 9,30 $", () => { const r = k.trajet(250, false, 8.5, 1.75, 0, 4); near(r.litres, 21.25, 1e-9, "L"); near(r.essence, 37.1875, 1e-9, "$"); near(r.part, 9.296875, 1e-9, "part"); });
  t("aller-retour double la distance ; autres frais 15 ¢/km", () => { const r = k.trajet(100, true, 10, 2, 15, 2); assert.equal(r.km, 200); near(r.essence, 40, 1e-9, "ess"); near(r.autres, 30, 1e-9, "us"); near(r.parKm, 0.35, 1e-9, "$/km"); });
}
// --- /peinture ---
{
  const k = await K("/peinture");
  t("pièce 4,5 × 3,5 × 2,4 m, 1 porte, 1 fenêtre : murs 38,4 - 3,35 = 35,05 m²", () => { const r = k.peinture(4.5, 3.5, 2.4, 1, 1, 1.85, 1.5, false, 2, 10); near(r.brut, 38.4, 1e-9, "brut"); near(r.murs, 35.05, 1e-9, "murs"); near(r.litres, 7.01, 1e-9, "L"); near(r.gallons, 7.01 / 3.785411784, 1e-9, "gal"); });
  t("plafond ajouté : +15,75 m²", () => near(k.peinture(4.5, 3.5, 2.4, 0, 0, 1.85, 1.5, true, 1, 10).plafond, 15.75, 1e-9, "plafond"));
  t("ouvertures > murs : jamais négatif", () => assert.equal(k.peinture(1, 1, 1, 5, 5, 10, 10, false, 1, 10).murs, 0));
}
// --- /mot-de-passe ---
{
  const k = await K("/mot-de-passe");
  const { webcrypto } = await import("node:crypto");
  const rnd = (m) => k.randInt(m, (a) => webcrypto.getRandomValues(a));
  t("longueur, familles garanties, pas d'ambigus", () => {
    for (let i = 0; i < 300; i++) {
      const r = k.gen(12, { lo: 1, up: 1, di: 1, sy: 1 }, true, rnd);
      assert.equal(r.mdp.length, 12); assert.match(r.mdp, /[a-z]/); assert.match(r.mdp, /[A-Z]/); assert.match(r.mdp, /[0-9]/); assert.match(r.mdp, /[^a-zA-Z0-9]/); assert.doesNotMatch(r.mdp, /[Il1O0]/);
    }
  });
  t("aucune famille / longueur trop courte -> null", () => { assert.equal(k.gen(8, {}, false, rnd), null); assert.equal(k.gen(2, { lo: 1, up: 1, di: 1 }, false, rnd), null); });
  t("entropie = longueur × log2(taille du jeu)", () => { const r = k.gen(16, { lo: 1, di: 1 }, false, rnd); near(r.bits, 16 * Math.log2(36), 1e-9, "bits"); });
  t("tirage uniforme (khi-deux sur 10 valeurs, 100 000 tirages)", () => { const c = Array(10).fill(0); for (let i = 0; i < 100000; i++) c[rnd(10)]++; const chi = c.reduce((s, x) => s + (x - 10000) ** 2 / 10000, 0); assert.ok(chi < 27.9, "chi2 " + chi); });
  t("rejet : randInt n'utilise jamais une valeur au-delà de la limite", () => { const seq = [4294967295, 4294967290, 7]; let i = 0; assert.equal(k.randInt(10, (a) => { a[0] = seq[i++]; }), 7); });
}
// --- /reer ---
{
  const k = await K("/reer");
  t("REER : économie = impôt(revenu) - impôt(revenu - cotisation), Ontario 100 000 $, 10 000 $", () => { const r = k.reer("ON", 100000, 10000); near(r.economie, k.total("ON", 100000) - k.total("ON", 90000), 1e-9, "éco"); near(r.taux, r.economie / 10000, 1e-12, "taux"); assert.ok(r.taux > 0.25 && r.taux < 0.40, "taux " + r.taux); });
  t("REER : dans un seul palier, économie = cotisation × taux marginal (QC, 40 000 $, 1 000 $)", () => { const r = k.reer("QC", 40000, 1000); near(r.economie, 1000 * (0.14 * 0.835 + 0.14 + 0), 0.01, "éco"); });
  t("REER : cotisation limitée au revenu ; 0 $ -> 0", () => { assert.equal(k.reer("ON", 5000, 9000).cotisation, 5000); assert.equal(k.reer("ON", 80000, 0).economie, 0); });
}
// --- /prix-unitaire ---
{
  const k = await K("/prix-unitaire");
  t("prix unitaire : 500 g à 3,99 $ vs 1,5 kg à 10,49 $ -> le gros format gagne", () => { const r = k.comparer([{ nom: "A", prix: 3.99, qte: 500, unite: "g" }, { nom: "B", prix: 10.49, qte: 1.5, unite: "kg" }]); assert.equal(r.meilleur, 1); near(k.prixBase(3.99, 500, "g") * 1000, 7.98, 1e-9, "$/kg A"); near(k.prixBase(10.49, 1.5, "kg") * 1000, 6.9933, 1e-3, "$/kg B"); near(r.lignes[0].ecart, 7.98 / 6.99333 - 1, 1e-3, "écart"); });
  t("prix unitaire : lb et oz (16 oz = 1 lb), L et ml (1 L = 1000 ml)", () => { near(k.prixBase(4, 16, "oz"), k.prixBase(4, 1, "lb"), 1e-12, "oz/lb"); near(k.prixBase(2, 1, "l"), k.prixBase(2, 1000, "ml"), 1e-12, "L/ml"); });
  t("prix unitaire : égalité détectée, quantité nulle ignorée", () => { assert.equal(k.comparer([{ nom: "A", prix: 2, qte: 1, unite: "kg" }, { nom: "B", prix: 4, qte: 2, unite: "kg" }]).egalite, true); assert.equal(k.comparer([{ nom: "A", prix: 2, qte: 0, unite: "kg" }]), null); });
}
// --- /conversions ---
{
  const k = await K("/conversions");
  t("5 pi 7 po = 170,18 cm ; 170,18 cm = 5 pi 7 po", () => { near(k.pieds(5, 7), 170.18, 1e-9, "cm"); const r = k.cmEnPieds(170.18); assert.equal(r.pieds, 5); near(r.pouces, 7, 1e-9, "po"); });
  t("1 mille = 1,609344 km ; 100 km/h = 62,137 mi/h ; 1 gallon US = 3,785 L ; 1 gallon imp. = 4,546 L", () => { near(k.conv("Longueur", 1, "mille").km, 1.609344, 1e-9, "mi"); near(k.conv("Vitesse", 100, "km/h")["mi/h"], 62.1371, 1e-3, "vit"); near(k.conv("Volume", 1, "gallon US").L, 3.785411784, 1e-9, "gal"); near(k.conv("Volume", 1, "gallon impérial").L, 4.54609, 1e-9, "gal imp"); });
  t("150 lb = 68,04 kg ; 1 kg = 2,2046 lb ; 1 pi² = 0,0929 m² ; 1 acre = 4 046,86 m²", () => { near(k.conv("Masse", 150, "lb").kg, 68.0389, 1e-3, "lb"); near(k.conv("Masse", 1, "kg").lb, 2.20462, 1e-4, "kg"); near(k.conv("Surface", 1, "pi²")["m²"], 0.09290304, 1e-9, "pi²"); near(k.conv("Surface", 1, "acre")["m²"], 4046.8564224, 1e-6, "acre"); });
  t("température : 98,6 °F = 37 °C ; 0 K = -273,15 °C ; -40 identiques", () => { near(k.temp(98.6, "°F")["°C"], 37, 1e-9, "f"); near(k.temp(0, "K")["°C"], -273.15, 1e-9, "k"); near(k.temp(-40, "°C")["°F"], -40, 1e-9, "-40"); });
  t("consommation : 8,5 L/100 km ≈ 27,7 mi/gal US ; aller-retour", () => { near(k.mpgUS(8.5), 27.67, 0.01, "mpg"); near(k.l100(k.mpgUS(8.5)), 8.5, 1e-9, "aller-retour"); });
  t("toutes les catégories : aller-retour d'unité exact", () => { for (const c of Object.keys(k.CATS)) { const f = k.CATS[c]; if (!f) continue; const us = Object.keys(f); const base = k.conv(c, 7, us[0]); for (const u of us) near(k.conv(c, base[u], u)[us[0]], 7, 1e-9, c + " " + u); } });
}
// --- /pourcentage ---
{
  const k = await K("/pourcentage");
  t("15 % de 80 = 12 ; 20 sur 80 = 25 % ; 80 -> 100 = +25 % ; 100 -> 80 = -20 %", () => { near(k.de(15, 80), 12, 1e-12, "de"); near(k.part(20, 80), 25, 1e-12, "part"); near(k.variation(80, 100), 25, 1e-12, "+"); near(k.variation(100, 80), -20, 1e-12, "-"); assert.equal(k.variation(0, 5), null); assert.equal(k.part(1, 0), null); });
  t("rabais de 30 % sur 100 $ = 70 $ ; 30 % puis 20 % = 56 $ (44 % au total)", () => { const a = k.rabais(100, 30, 0, false); assert.equal(a.final, 7000); assert.equal(a.economie, 3000); const b = k.rabais(100, 30, 20, false); assert.equal(b.final, 5600); near(b.rabaisTotal, 44, 1e-9, "total"); });
  t("rabais avec taxes : 70 $ + TPS 3,50 + TVQ 6,98 = 80,48 $", () => { const r = k.rabais(100, 30, 0, true); assert.deepEqual([r.tps, r.tvq, r.total], [350, 698, 8048]); });
  t("hausse de 3 % sur 100 $ = 103 $ ; 50 % de baisse puis 50 % de hausse -> 75 $", () => { assert.equal(k.hausse(100, 3).nouveau, 10300); assert.equal(k.hausse(k.rabais(100, 50, 0, false).final / 100, 50).nouveau, 7500); });
}
// --- /code-qr ---
{
  const k = await K("/code-qr");
  const sha = (rows) => createHash("sha256").update(rows.map((r) => r.map((b) => (b ? 1 : 0)).join("")).join("\n")).digest("hex");
  // Empreintes de référence : matrices produites par notre encodeur et vérifiées module par module
  // contre la bibliothèque Python « qrcode » (mode octets, même version, correction et masque).
  t("empreintes de référence (versions 2, 3, 3, 18 ; masques automatiques et forcés)", () => {
    const g = (txt, e, m) => k.qr(txt, e, 1, m);
    let r = g("https://telepitpit.com/pige-de-noel", "M"); assert.equal(r.version, 3); assert.equal(r.mask, 2); assert.equal(sha(r.modules), "b7943fdfc5859fb500b4e51fcc4f1becd7afeb9de20c6c102cc97abc4dbe017d");
    r = g("Café ☕ Noël 🎄", "Q", 3); assert.equal(r.version, 2); assert.equal(sha(r.modules), "0aa92efb3e08aad89fe4341789f90e3e6e9cafa2c963190e0bb6bcbfdf710d83");
    r = g("WIFI:T:WPA;S:Mon réseau;P:motdepasse123;;", "L"); assert.equal(r.version, 3); assert.equal(r.mask, 5); assert.equal(sha(r.modules), "3b50d33f43a5624dfa5962d88cdd3cbac363627628fd062678f43935344664da");
    r = g("z".repeat(300), "H", 0); assert.equal(r.version, 18); assert.equal(sha(r.modules), "d7a7fc85f1e78478966c4b248ed824d4701d999ded124badbd198ea5fa2db0b1");
  });
  t("structure : taille 17 + 4×version, motifs de repérage, synchronisation, module sombre", () => {
    const r = k.qr("bonjour", "M"), n = r.size, m = r.modules; assert.equal(n, 17 + 4 * r.version);
    for (const [x0, y0] of [[0, 0], [n - 7, 0], [0, n - 7]]) { for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) assert.equal(m[y0 + j][x0 + i], Math.max(Math.abs(i - 3), Math.abs(j - 3)) !== 2, "repérage"); }
    for (let i = 8; i < n - 8; i++) { assert.equal(m[6][i], i % 2 === 0); assert.equal(m[i][6], i % 2 === 0); } assert.equal(m[n - 8][8], true);
  });
  t("capacités officielles (octets) : v1 L = 17, v1 M = 14, v10 M = 213, v20 M = 666, v20 H = 382", () => { const cap = (v, e) => k.dataCapacity(v, e) - (v <= 9 ? 2 : 3); assert.equal(cap(1, 0), 17); assert.equal(cap(1, 1), 14); assert.equal(cap(10, 1), 213); assert.equal(cap(20, 1), 666); assert.equal(cap(20, 3), 382); });
  t("limite : le plus grand texte accepté passe, un octet de plus -> null ; version minimale suffisante", () => { assert.ok(k.qr("a".repeat(666), "M")); assert.equal(k.qr("a".repeat(667), "M"), null); assert.equal(k.qr("a".repeat(14), "M").version, 1); assert.equal(k.qr("a".repeat(15), "M").version, 2); });
  t("Wi-Fi : échappement de ; , : \\ \" et formes sans mot de passe / caché", () => {
    assert.equal(k.wifi("Mon;Wi:Fi", 'p,a\\s"s', "WPA", false), 'WIFI:T:WPA;S:Mon\\;Wi\\:Fi;P:p\\,a\\\\s\\"s;;');
    assert.equal(k.wifi("Café", "", "nopass", true), "WIFI:T:nopass;S:Café;H:true;;");
  });
}
// --- /taux-horaire ---
{
  const k = await K("/taux-horaire");
  t("28,50 $/h × 40 h × 52 sem. = 59 280 $ ; retour = 28,50 $/h", () => { near(k.annuel(28.5, 40, 52), 59280, 1e-9, "annuel"); near(k.horaire(59280, 40, 52), 28.5, 1e-9, "horaire"); });
  t("60 000 $ à 37,5 h × 52 = 30,77 $/h ; 50 semaines payées", () => { near(k.horaire(60000, 37.5, 52), 30.769, 1e-3, "h"); near(k.annuel(30, 40, 50), 60000, 1e-9, "50 sem."); assert.ok(Number.isNaN(k.horaire(1, 0, 52))); });
  t("périodes : 52 000 $ = 4 333,33 $/mois = 2 000 $ aux deux semaines", () => { const p = k.periodes(52000, 40); near(p.mensuel, 4333.333, 1e-3, "mois"); near(p.deuxSem, 2000, 1e-9, "2 sem"); near(p.semaine, 1000, 1e-9, "sem"); });
}
// --- /pret-auto ---
{
  const k = await K("/pret-auto");
  t("30 000 $ financés, 6 %, 60 mois, mensuel = 579,98 $ ; intérêts 4 798,80 $", () => { const r = k.pret(30000, 0, 0, 6, 60, 12, false); near(r.paiement, 579.98, 0.01, "paiement"); near(r.interets, 4798.8, 0.5, "intérêts"); assert.equal(r.paiements, 60); });
  t("acompte et échange : 35 000 $ - 5 000 $ - 8 000 $ = 22 000 $ financés ; coût total = paiements + acompte + échange", () => { const r = k.pret(35000, 5000, 8000, 7, 72, 12, false); near(r.finance, 22000, 1e-9, "financé"); near(r.coutTotal, r.total + 13000, 1e-6, "coût"); });
  t("taxes sur (prix - échange) : 30 000 $ - 10 000 $ -> 20 000 $ × 14,975 % = 2 995 $ ; financé 22 995 $", () => { const r = k.pret(30000, 0, 10000, 5, 60, 12, true); near(r.taxes, 2995, 0.02, "taxes"); near(r.finance, 30000 + 2995 - 10000, 0.02, "financé"); });
  t("taux 0 % : capital / paiements ; hebdomadaire = 52 × 5 paiements / 60 mois", () => { near(k.pret(12000, 0, 0, 0, 48, 12, false).paiement, 250, 1e-9, "0 %"); assert.equal(k.pret(12000, 0, 0, 5, 60, 52, false).paiements, 260); });
  t("acompte >= achat : rien à financer, pas de division par zéro", () => { const r = k.pret(10000, 10000, 0, 5, 60, 12, false); assert.equal(r.finance, 0); assert.equal(r.paiement, 0); });
  t("un paiement plus court coûte moins d'intérêts", () => assert.ok(k.pret(30000, 0, 0, 6, 48, 12, false).interets < k.pret(30000, 0, 0, 6, 84, 12, false).interets));
}
// --- /feuille-de-temps ---
{
  const k = await K("/feuille-de-temps");
  t("8 h 30 à 17 h avec 30 min de pause = 8 h 00 ; sans pause 8 h 30", () => { assert.equal(k.duree("08:30", "17:00", 30), 480); assert.equal(k.duree("08:30", "17:00", 0), 510); });
  t("quart de nuit : 22 h à 6 h = 8 h", () => assert.equal(k.duree("22:00", "06:00", 0), 480));
  t("formats invalides ou pause trop longue -> null", () => { assert.equal(k.duree("", "17:00", 0), null); assert.equal(k.duree("9:00", "9:30", 45), null); assert.equal(k.duree("25:00", "17:00", 0), null); });
  t("semaine de 5 jours de 7 h 30 = 37 h 30 = 37,5 h ; affichage", () => { const j = ["a", "b", "c", "d", "e"].map(() => ({ d: "09:00", f: "17:00", p: 30 })); const r = k.semaine(j, 40, 20); assert.equal(r.minutes, 2250); assert.equal(k.hm(r.minutes), "37 h 30"); assert.equal(k.dec(r.minutes), 37.5); assert.equal(r.supMinutes, 0); near(r.brut, 750, 1e-9, "brut"); });
  t("heures supplémentaires : 45 h avec seuil 40 -> 5 h", () => { const j = Array(5).fill({ d: "08:00", f: "17:00", p: 0 }); const r = k.semaine(j, 40, 0); assert.equal(r.minutes, 2700); assert.equal(r.supMinutes, 300); assert.equal(r.reg, 2400); });
  t("décimal : 7 h 20 = 7,33 ; 0 h 05 = 0,08", () => { assert.equal(k.dec(440), 7.33); assert.equal(k.dec(5), 0.08); });
}
// --- /compteur-de-mots ---
{
  const k = await K("/compteur-de-mots");
  t("mots : « C'est l'été, n'est-ce pas ? » = 4 mots ; ponctuation seule ignorée", () => { const r = k.stats("C'est l'été, n'est-ce pas ?"); assert.equal(r.mots, 4); assert.equal(r.phrases, 1); });
  t("caractères : espaces compris / sans, émoji = 1, accents", () => { const r = k.stats("Noël 🎄 à tous"); assert.equal(r.car, 13); assert.equal(r.sansEsp, 10); });
  t("phrases et paragraphes", () => { const r = k.stats("Un. Deux! Trois?\n\nQuatre…\n\n\nCinq sans point"); assert.equal(r.phrases, 5); assert.equal(r.paragraphes, 3); assert.equal(r.mots, 7); });
  t("texte vide = zéros ; seulement des espaces = zéro mot", () => { const r = k.stats(""); assert.deepEqual([r.mots, r.car, r.phrases, r.paragraphes, r.lignes], [0, 0, 0, 0, 0]); assert.equal(k.stats("  \n \t ").mots, 0); });
  t("temps de lecture : 238 mots = 1 min ; 150 mots de parole = 1 min", () => { const txt = Array(238).fill("mot").join(" "); near(k.stats(txt).lecture, 1, 1e-9, "lecture"); assert.equal(k.duree(1), "1 min 00 s"); assert.equal(k.duree(0.5), "30 s"); assert.equal(k.duree(0), "0 s"); near(k.stats(Array(150).fill("a").join(" ")).parole, 1, 1e-9, "parole"); });
  t("lignes : CRLF compté comme une ligne", () => assert.equal(k.stats("a\r\nb\r\nc").lignes, 3));
}

// --- Lot 1 : taxe de bienvenue, voiture, frais de garde, CELI, partage de facture, dates ---
{
  const k = await K("/taxe-de-bienvenue"), A = k.B.annees, a26 = !!(A[2026] && A[2026].montreal), a27 = !!(A[2027] && !A[2027].montreal);
  t26(a26, "bienvenue : tranches de base 2026 sur 350 000 $ = 314,50 + 2 521 + 525 = 3 360,50 $ (Québec.ca arrondit à 3 361 $)", () => { const r = k.calcul({ prix: 350000, ville: "autre", annee: 2026 }); near(r.droit, 3360.5, 0.001, "droit"); assert.equal(r.lignes.length, 3); });
  t26(a26, "bienvenue : Montréal 2026 sur 700 000 $ = 9 349 $ ; sur 552 300 $ = 6 395 $ (exemple de la Ville)", () => { near(k.calcul({ prix: 700000, ville: "montreal", annee: 2026 }).droit, 9349, 0.001, "700k"); near(k.calcul({ prix: 552300, ville: "montreal", annee: 2026 }).droit, 6395, 0.001, "552k"); });
  t26(a26, "bienvenue : Montréal et la base coïncident jusqu'à 552 300 $ ; au-delà Montréal coûte plus", () => { for (const p of [1000, 62900, 100000, 315000, 552300]) near(k.calcul({ prix: p, ville: "montreal", annee: 2026 }).droit, k.calcul({ prix: p, ville: "autre", annee: 2026 }).droit, 0.001, "p" + p); assert.ok(k.calcul({ prix: 600000, ville: "montreal", annee: 2026 }).droit > k.calcul({ prix: 600000, ville: "autre", annee: 2026 }).droit); });
  t26(a27, "bienvenue : exercice 2027 (seuils indexés de 2,4173 %) ; grille de Montréal 2027 absente = refus", () => { near(k.calcul({ prix: 322600, ville: "autre", annee: 2027 }).droit, 2904, 0.001, "2027"); assert.equal(k.calcul({ prix: 1, ville: "montreal", annee: 2027 }).ok, false); });
  t26(a26, "bienvenue : base = le plus élevé du prix et de la valeur marchande", () => { assert.equal(k.calcul({ prix: 300000, valeur: 450000, ville: "autre", annee: 2026 }).base, 450000); assert.equal(k.calcul({ prix: 500000, valeur: 450000, ville: "autre", annee: 2026 }).base, 500000); });
  t26(a26, "bienvenue : croissant en fonction du prix, sans saut aux seuils (Montréal, 2026)", () => { let p = 0, x0 = 0; for (const x of [0, 1, 62899, 62900, 62901, 314999, 315000, 315001, 552300, 552301, 1104700, 1104701, 2136500, 3113000, 3113001, 1e7]) { const d = k.calcul({ prix: x, ville: "montreal", annee: 2026 }).droit; assert.ok(d >= p, "x=" + x); assert.ok(d - p <= (x - x0) * 0.04 + 0.01, "pas de saut à " + x); p = d; x0 = x; } });
  t("bienvenue : crédit première habitation = 5 000 $ + 25 % de l'excédent, 5 875 $ au plus", () => { near(k.credit(3000), 3000, 1e-9, "c3000"); near(k.credit(5000), 5000, 1e-9, "c5000"); near(k.credit(6000), 5250, 1e-9, "c6000"); near(k.credit(8500), 5875, 1e-9, "c8500"); near(k.credit(20000), 5875, 1e-9, "cmax"); });
}
{
  const k = await K("/voiture-electrique");
  t("voiture : 15 000 km, 8,5 L/100 km à 1,75 $ = 14,875 $ aux 100 km ; 18 kWh/100 km à 10 ¢ avec taxes = 2,0696 $", () => { const r = k.calcul({ km: 15000, l100: 8.5, prixL: 1.75, kwh100: 18, cents: 10, taxes: true, surcout: 10000 }); near(r.ess100, 14.875, 1e-9, "e"); near(r.el100, 2.06955, 1e-5, "v"); near(r.essAn, 2231.25, 1e-6, "an"); near(r.economie, 2231.25 - 310.43, 0.01, "eco"); near(r.annees, 10000 / r.economie, 1e-9, "amort"); });
  t("voiture : sans économie, pas d'amortissement ; sans taxes moins cher", () => { assert.equal(k.calcul({ km: 1000, l100: 1, prixL: 0.1, kwh100: 50, cents: 50, taxes: false, surcout: 1000 }).annees, null); assert.ok(k.calcul({ km: 1, l100: 1, prixL: 1, kwh100: 10, cents: 10, taxes: false }).el100 < k.calcul({ km: 1, l100: 1, prixL: 1, kwh100: 10, cents: 10, taxes: true }).el100); });
}
{
  const k = await K("/frais-de-garde"), G = k.G, A = G.annee === 2026;
  t("garde : le taux du crédit descend avec le revenu, de 78 % à 67 %, sans trou ni inversion", () => { let p = 1; for (let r = 0; r <= 300000; r += 250) { const x = k.taux(r); assert.ok(x <= p + 1e-12 && x >= G.tauxMin - 1e-12, "r=" + r); p = x; } assert.equal(k.taux(0), 0.78); assert.equal(k.taux(1e9), G.tauxMin); });
  t26(A, "garde 2026 : 85 000 $ = 70 % ; 25 305 $ = 78 % ; 25 306 $ = 75 % ; 122 291 $ = 67 %", () => { assert.equal(k.taux(85000), 0.7); assert.equal(k.taux(25305), 0.78); assert.equal(k.taux(25306), 0.75); assert.equal(k.taux(122291), 0.67); });
  t26(A, "garde 2026 : un enfant de moins de 7 ans, 9 000 $ à 85 000 $ = crédit de 6 300 $, net 2 700 $ ; plafond 12 525 $", () => { const c = k.credit(85000, 1, 0, 9000); near(c.credit, 6300, 1e-6, "credit"); near(c.net, 2700, 1e-6, "net"); const d = k.credit(85000, 1, 0, 20000); near(d.admis, 12525, 1e-9, "plafond"); near(d.credit, 12525 * 0.7, 1e-6, "plafonné"); });
  t26(A, "garde 2026 : CPE à 9,65 $ × 260 jours = 2 509 $ par enfant", () => { near(k.cpe(1, 260).annuel, 2509, 1e-9, "cpe"); near(k.cpe(2, 260).annuel, 5018, 1e-9, "cpe2"); });
  t("garde : le crédit ne dépasse jamais les frais, ni le plafond ; plusieurs enfants cumulent les plafonds", () => { for (const f of [0, 100, 5000, 50000]) { const c = k.credit(40000, 2, 1, f); assert.ok(c.credit <= f + 1e-9 && c.admis <= c.plafond + 1e-9); } assert.equal(k.credit(1, 2, 1, 1e6).plafond, 2 * G.plafonds.moins7 + G.plafonds.autre); });
}
{
  const k = await K("/celi"), C = k.C, c26 = C.annee === 2026;
  t26(c26, "celi : né en 1990, tout le plafond depuis 2009 (109 000 $ en 2026) ; cotisé 50 000 $, retiré 5 000 $ avant = 64 000 $", () => { const r = k.droits({ naissance: 1990, annee: 2026, cotise: 50000, retraitsAvant: 5000, retraitsCetteAnnee: 0 }); assert.equal(r.cumul, 109000); assert.equal(r.disponibles, 64000); assert.equal(r.debut, 2009); });
  t26(c26, "celi : né en 2000 = droits dès 2018 ; arrivé en 2020 = dès 2020 ; mineur = rien ; excédent signalé", () => { assert.equal(k.droits({ naissance: 2000, annee: 2026, cotise: 0, retraitsAvant: 0, retraitsCetteAnnee: 0 }).cumul, 57000); assert.equal(k.droits({ naissance: 1980, arrivee: 2020, annee: 2026, cotise: 0, retraitsAvant: 0, retraitsCetteAnnee: 0 }).cumul, 45500); const m = k.droits({ naissance: 2015, annee: 2026, cotise: 0, retraitsAvant: 0, retraitsCetteAnnee: 0 }); assert.equal(m.cumul, 0); assert.equal(m.lignes.length, 0); const e = k.droits({ naissance: 1990, annee: 2026, cotise: 120000, retraitsAvant: 0, retraitsCetteAnnee: 0 }); assert.equal(e.surplus, 11000); });
  t26(c26, "celi : les retraits de l'année ne reviennent qu'au 1er janvier", () => { const r = k.droits({ naissance: 1990, annee: 2026, cotise: 100000, retraitsAvant: 0, retraitsCetteAnnee: 4000 }); assert.equal(r.disponibles, 9000); assert.equal(r.auPremierJanvier, 13000); });
  t("celi : le cumul est croissant, égal à la somme des plafonds, et la table couvre 2009 à l'année en cours", () => { for (let y = 2009; y <= C.annee; y++) assert.ok(C.plafonds[y] > 0, "plafond " + y); let s = 0; for (const l of k.droits({ naissance: 1980, annee: C.annee, cotise: 0, retraitsAvant: 0, retraitsCetteAnnee: 0 }).lignes) { s += l.plafond; assert.equal(l.cumul, s); } });
  t26(c26, "celiapp : ouvert en 2024, 8 000 $ cotisés = 16 000 $ disponibles en 2026 (8 000 de report) ; plafond à vie 40 000 $", () => { const r = k.celiapp({ ouverture: 2024, annee: 2026, cotise: 8000 }); assert.equal(r.disponibles, 16000); assert.equal(r.restantVie, 32000); const f = k.celiapp({ ouverture: 2023, annee: 2030, cotise: 40000 }); assert.equal(f.restantVie, 0); assert.equal(f.disponibles, 0); assert.equal(k.celiapp({ ouverture: 2023, annee: 2026, cotise: 40000 }).excedent, 8000, "en 2026, au plus 4 × 8 000 $ ont pu être cotisés"); assert.equal(k.celiapp({ ouverture: 2022, annee: 2026, cotise: 0 }).ok, false); });
  t("celiapp : jamais plus que le plafond à vie ni que 16 000 $ en une année ; l'excédent est signalé", () => { for (const c of [0, 1, 8000, 20000, 39999, 40000, 45000]) { const r = k.celiapp({ ouverture: 2023, annee: 2030, cotise: c }); assert.ok(r.disponibles <= C.celiapp.annuel + C.celiapp.report && r.disponibles <= C.celiapp.vie - Math.min(c, C.celiapp.vie) + 0, "c=" + c + " " + r.disponibles); assert.equal(r.excedent, Math.max(0, c - C.celiapp.vie) , "exc " + c); } });
}
{
  const k = await K("/partage-facture");
  t("partage : A paie 90 $, trois autres ont leur part de 30 $ : deux virements", () => { const r = k.calculer([{ nom: "A", paye: 120 }, { nom: "B", paye: 0 }, { nom: "C", paye: 0 }, { nom: "D", paye: 0 }]); assert.deepEqual(r.dues, [3000, 3000, 3000, 3000]); assert.equal(r.virements.length, 3); assert.ok(r.virements.every((v) => v.a === 0 && v.cents === 3000)); });
  t("partage : la somme des parts est exacte au sou (100 $ à trois = 33,34 + 33,33 + 33,33)", () => { const r = k.calculer([{ nom: "A", paye: 100 }, { nom: "B", paye: 0 }, { nom: "C", paye: 0 }]); assert.equal(r.dues.reduce((a, b) => a + b, 0), 10000); assert.deepEqual([...r.dues].sort(), [3333, 3333, 3334]); });
  t("partage : demi-part ; deux couples indépendants se règlent en deux virements, pas trois", () => { const r = k.calculer([{ paye: 100 }, { paye: 0, poids: 2 }, { paye: 0 }]); assert.deepEqual(r.dues, [2500, 5000, 2500]); const q = k.calculer([{ paye: 10 }, { paye: 0 }, { paye: 5 }, { paye: 15 }]); assert.equal(q.virements.length, 2); });
  t("partage : le minimum est atteint (comparé à la recherche exhaustive) et chaque personne est quitte", () => {
    let graine = 12345; const alea = () => ((graine = (graine * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let essai = 0; essai < 300; essai++) {
      const n = 2 + Math.floor(alea() * 7), P = Array.from({ length: n }, () => ({ paye: Math.floor(alea() * 8) * 10 + (alea() < 0.3 ? 0 : Math.floor(alea() * 3)) }));
      if (P.every((p) => p.paye === 0)) continue;
      const r = k.calculer(P); assert.ok(r.ok);
      const net = r.solde.slice(); for (const v of r.virements) { net[v.de] += v.cents; net[v.a] -= v.cents; assert.ok(v.cents > 0 && v.de !== v.a); } assert.ok(net.every((x) => x === 0), "quitte " + JSON.stringify(P));
      const nz = r.solde.filter((x) => x !== 0); let meilleur = 0; // nombre maximal de groupes de somme nulle, recalculé ici (sans la ruse de dp du module : on teste chaque sous-ensemble)
      const m = nz.length;
      const dp = new Array(1 << m).fill(0); for (let mask = 1; mask < 1 << m; mask++) { let s2 = 0, best = 0; for (let b = 0; b < m; b++) if (mask & (1 << b)) { s2 += nz[b]; best = Math.max(best, dp[mask ^ (1 << b)]); } dp[mask] = best + (s2 === 0 ? 1 : 0); } meilleur = m ? dp[(1 << m) - 1] : 0;
      assert.equal(r.virements.length, m - meilleur, "minimum " + JSON.stringify(r.solde));
    }
  });
  t("partage : refus (une personne, personne n'a payé, trop de monde, part nulle)", () => { assert.equal(k.calculer([{ paye: 5 }]).ok, false); assert.equal(k.calculer([{ paye: 0 }, { paye: 0 }]).ok, false); assert.equal(k.calculer(Array.from({ length: 17 }, () => ({ paye: 1 }))).ok, false); assert.equal(k.calculer([{ paye: 1 }, { paye: 1, poids: 0 }]).ok, false); assert.equal(k.calculer([{ paye: 5 }, { paye: 5 }]).virements.length, 0); });
}
{
  const k = await K("/calcul-de-dates");
  t("dates : âge exact au jour près, anniversaire du 29 février le 28 les années non bissextiles", () => { let r = k.age("1990-05-15", "2026-11-12"); assert.deepEqual([r.ans, r.mois, r.jours, r.totalJours, r.prochain, r.joursAvant, r.nee], [36, 5, 28, 13330, "2027-05-15", 184, "mardi"]); r = k.age("2000-02-29", "2026-02-28"); assert.deepEqual([r.ans, r.mois, r.jours, r.joursAvant], [26, 0, 0, 0]); r = k.age("2000-02-29", "2025-02-27"); assert.deepEqual([r.ans, r.mois, r.jours], [24, 11, 29]); r = k.age("2024-02-29", "2028-02-29"); assert.deepEqual([r.ans, r.mois, r.jours], [4, 0, 0]); assert.equal(k.age("2026-01-02", "2026-01-01").ok, false); });
  t("dates : jours entre deux dates (année non bissextile 364, bissextile 365), ordre inversé accepté", () => { assert.equal(k.entre("2026-01-01", "2026-12-31").jours, 364); assert.equal(k.entre("2028-01-01", "2028-12-31").jours, 365); assert.equal(k.entre("2026-03-01", "2026-01-31").inverse, true); assert.equal(k.entre("2026-03-01", "2026-01-31").jours, 29); assert.equal(k.entre("2026-05-05", "2026-05-05").jours, 0); });
  t("dates : plus ou moins N jours, semaines, mois (fin de mois), années", () => { assert.equal(k.ajouter("2026-11-12", 90, "jours").date, "2027-02-10"); assert.equal(k.ajouter("2026-01-31", 1, "mois").date, "2026-02-28"); assert.equal(k.ajouter("2028-01-31", 1, "mois").date, "2028-02-29"); assert.equal(k.ajouter("2026-03-31", -1, "mois").date, "2026-02-28"); assert.equal(k.ajouter("2024-02-29", 1, "ans").date, "2025-02-28"); assert.equal(k.ajouter("2026-11-12", 2, "semaines").date, "2026-11-26"); assert.equal(k.ajouter("2026-11-12", -12, "mois").date, "2025-11-12"); assert.equal(k.ajouter("2026-11-12", 1e6, "ans").ok, false); assert.equal(k.ajouter("2026-02-30", 1, "jours").ok, false); });
  t("dates : aller-retour (ajouter N jours puis mesurer l'écart) sur 2 000 cas", () => { let g = 7; for (let i = 0; i < 2000; i++) { g = (g * 48271) % 2147483647; const n = (g % 60000) - 30000, d = k.ajouter("2026-06-15", n, "jours"); assert.ok(d.ok); { const e = k.entre("2026-06-15", d.date); assert.equal(e.jours, Math.abs(n)); } } });
}

// --- Lot 2 : loyer, RQAP, assurance-emploi, allocations pour enfants, maison neuve, fuseaux horaires ---
{
  const k = await K("/loyer"), T = k.T, A = T.annee === 2026;
  t26(A, "loyer 2026 : 950 $ à 3,1 % = 29,45 $ ; services : 200 $ à 6,7 % et le reste à 3,1 %", () => { near(k.calcul({ loyer: 950, annee: 2026, services: 0, logements: 1 }).base, 29.45, 1e-9, "base"); const r = k.calcul({ loyer: 950, annee: 2026, services: 200, logements: 1 }); near(r.base, 750 * 0.031, 1e-9, "base"); near(r.services, 200 * 0.067, 1e-9, "services"); near(r.nouveau, 950 + 750 * 0.031 + 13.4, 1e-9, "nouveau"); });
  t26(A, "loyer : la hausse des taxes ne compte qu'au-delà du pourcentage de base, par logement et par mois ; 5 % des travaux par logement", () => { near(k.calcul({ loyer: 1000, annee: 2026, taxesAvant: 10000, taxesApres: 11000, logements: 4 }).taxes, (11000 - 10000 * 1.031) / 4 / 12, 1e-9, "taxes"); assert.equal(k.calcul({ loyer: 1000, annee: 2026, taxesAvant: 10000, taxesApres: 10200, logements: 4 }).taxes, 0); near(k.calcul({ loyer: 1000, annee: 2026, assurAvant: 2000, assurApres: 3000, logements: 2 }).assurances, (3000 - 2000 * 1.031) / 2 / 12, 1e-9, "assurances"); near(k.calcul({ loyer: 1000, annee: 2026, immo: 24000, logements: 4 }).immobilisation, 0.05 * 24000 / 4 / 12, 1e-9, "immo"); });
  t("loyer : l'augmentation totale est la somme des parties, jamais négative ; refus d'un loyer nul ou de services supérieurs au loyer", () => { const r = k.calcul({ loyer: 800, annee: T.annee, services: 100, taxesAvant: 5000, taxesApres: 9000, assurAvant: 900, assurApres: 800, immo: 6000, logements: 3 }); near(r.total, r.base + r.services + r.taxes + r.assurances + r.immobilisation, 1e-9, "somme"); assert.ok(r.total > 0 && r.assurances === 0); assert.equal(k.calcul({ loyer: 0, annee: T.annee, services: 0 }).ok, false); assert.equal(k.calcul({ loyer: 500, annee: T.annee, services: 600 }).ok, false); assert.equal(k.calcul({ loyer: 500, annee: 1999, services: 0 }).ok, false); });
}
{
  const k = await K("/rqap"), R = k.R, A = R.annee === 2026;
  t26(A, "RQAP 2026, régime de base, 65 000 $ : 18 sem. à 70 % + 7 à 70 % + 25 à 55 % = 39 062,50 $ ; cotisation 0,430 %", () => { const r = k.calcul({ revenu: 65000, regime: "base", parent: "naissance" }); assert.equal(r.semaines, 50); near(r.total, 39062.5, 1e-6, "total"); near(r.lignes[0].hebdo, 875, 1e-9, "hebdo"); near(r.cotisation, 279.5, 1e-9, "cotisation"); near(k.cotisation(500000), 442.9, 1e-6, "cotisation maximale"); });
  t26(A, "RQAP 2026, régime particulier, l'autre parent : 3 sem. + 25 sem. à 75 % = 26 250 $ ; revenu plafonné à 103 000 $", () => { const r = k.calcul({ revenu: 65000, regime: "particulier", parent: "autre" }); assert.equal(r.semaines, 28); near(r.total, 26250, 1e-6, "total"); const g = k.calcul({ revenu: 500000, regime: "base", parent: "naissance" }); near(g.hebdoMoyen, 103000 / 52, 1e-9, "plafond"); assert.equal(g.plafonne, true); });
  t("RQAP : moins de semaines parentales prises = moins de prestations ; trop de semaines refusées ; revenu plus élevé, prestation plus élevée jusqu'au plafond", () => { const tout = k.calcul({ revenu: 50000, regime: "base", parent: "naissance" }), peu = k.calcul({ revenu: 50000, regime: "base", parent: "naissance", parentales: 10 }); assert.ok(peu.total < tout.total && peu.semaines === tout.semaines - 22); assert.equal(k.calcul({ revenu: 50000, regime: "base", parent: "naissance", parentales: 99 }).ok, false); assert.equal(k.calcul({ revenu: 50000, regime: "x", parent: "naissance" }).ok, false); let p = 0; for (let r = 2000; r <= 150000; r += 1000) { const t2 = k.calcul({ revenu: r, regime: "particulier", parent: "naissance" }).total; assert.ok(t2 >= p - 1e-9, "r=" + r); p = t2; } });
}
{
  const k = await K("/assurance-emploi"), A0 = k.A, A = A0.annee === 2026;
  t26(A, "AE 2026 : 55 000 $ par année = 582 $ par semaine ; 1 500 $ par semaine = plafonné à 729 $", () => { assert.equal(k.calcul({ remuneration: 55000, periode: "annuel" }).prestation, 582); const r = k.calcul({ remuneration: 1500, periode: "hebdomadaire" }); assert.equal(r.prestation, 729); assert.equal(r.plafonne, true); assert.equal(k.calcul({ remuneration: 1000, periode: "hebdomadaire" }).prestation, 550); });
  t("AE : croissante, jamais au-dessus du maximum, constante au-delà du maximum assurable ; le maximum publié = 55 % du maximum assurable ÷ 52 à 1 $ près", () => { let p = 0; for (let r = 0; r <= 200000; r += 500) { const x = k.calcul({ remuneration: r, periode: "annuel" }).prestation; assert.ok(x >= p && x <= A0.maximumHebdo, "r=" + r); p = x; } assert.equal(k.calcul({ remuneration: A0.maximumAssurable, periode: "annuel" }).prestation, k.calcul({ remuneration: A0.maximumAssurable * 3, periode: "annuel" }).prestation); assert.ok(Math.abs(A0.maximumHebdo - (A0.maximumAssurable * A0.taux) / 52) <= 1, "maximum publié"); });
}
{
  const k = await K("/allocations-enfants"), E = k.E, A = E.periode === "juillet 2026 à juin 2027";
  t26(A, "ACE 2026-2027 : les quatre exemples de l'ARC (13 376,00 ; 7 889,28 ; 18 414,03 ; 6 800,76 $) et un cinquième enfant sans effet", () => { near(k.ace({ revenu: 60000, moins6: 2, de6a17: 0 }).annuel, 13376, 0.01, "Fatima 60k"); near(k.ace({ revenu: 125000, moins6: 2, de6a17: 0 }).annuel, 7889.28, 0.01, "Fatima 125k"); near(k.ace({ revenu: 50000, moins6: 0, de6a17: 3 }).annuel, 18414.03, 0.01, "Julie 50k"); near(k.ace({ revenu: 150000, moins6: 0, de6a17: 3 }).annuel, 6800.76, 0.01, "Julie 150k"); near(k.ace({ revenu: 45000, moins6: 0, de6a17: 4 }).annuel, 25976.51, 0.01, "Stéphanie 45k"); near(k.ace({ revenu: 200000, moins6: 0, de6a17: 4 }).annuel, 6142.47, 0.01, "Stéphanie 200k"); near(k.ace({ revenu: 100000, moins6: 0, de6a17: 6 }).annuel, k.ace({ revenu: 100000, moins6: 0, de6a17: 4 }).annuel + 2 * E.ace.de6a17 - (k.ace({ revenu: 100000, moins6: 0, de6a17: 6 }).reduction - k.ace({ revenu: 100000, moins6: 0, de6a17: 4 }).reduction), 0.01, "5e et 6e enfants"); });
  t("ACE : maximum sous le premier seuil, décroissante sans saut, jamais négative, continue au second seuil", () => { const a = E.ace; assert.equal(k.ace({ revenu: a.seuils[0], moins6: 1, de6a17: 1 }).annuel, a.moins6 + a.de6a17); let p = Infinity; for (let r = 0; r <= 400000; r += 250) { const x = k.ace({ revenu: r, moins6: 1, de6a17: 2 }).annuel; assert.ok(x <= p + 1e-9 && x >= 0, "r=" + r); if (p !== Infinity) assert.ok(p - x <= 250 * 0.2, "pas de saut à " + r); p = x; } for (let kk = 0; kk < 4; kk++) near(a.taux1[kk] * (a.seuils[1] - a.seuils[0]), a.fixe2[kk], 1, "réduction continue au second seuil, " + (kk + 1) + " enfant(s)"); assert.equal(k.ace({ revenu: 1, moins6: 0, de6a17: 0 }).ok, false); });
  t("Allocation famille : maximum jusqu'au seuil, 4 % de réduction au-delà, minimum atteint au revenu annoncé, supplément monoparental, suppléments sans réduction", () => { const a = E.af, c = (o) => k.af({ scolaires: 0, handicapes: 0, enfants: 2, famille: "couple", ...o }); near(c({ revenu: a.seuilCouple }).base, 2 * a.maximum, 1e-9, "max"); near(c({ revenu: a.seuilCouple + 10000 }).base, 2 * a.maximum - 400, 1e-9, "réduction 4 %"); const r = c({ revenu: 1 }), min = c({ revenu: r.revenuMinimum + 1 }); near(min.base, 2 * a.minimum, 1e-9, "minimum"); near(c({ revenu: r.revenuMinimum - 100 }).base, 2 * a.minimum + 4, 0.01, "juste avant le minimum"); near(c({ revenu: 1, famille: "monoparentale" }).base, 2 * a.maximum + a.monoMaximum, 1e-9, "mono"); near(c({ revenu: 1e7, famille: "monoparentale" }).base, 2 * a.minimum + a.monoMinimum, 1e-9, "mono min"); assert.equal(c({ revenu: 1e7, scolaires: 2 }).scolaire, 2 * a.scolaire); assert.equal(c({ revenu: 1e7, handicapes: 1 }).handicap, a.handicapMensuel * 12); assert.equal(c({ revenu: 1, scolaires: 3 }).ok, false); assert.equal(k.af({ revenu: 1, famille: "couple", enfants: 0, scolaires: 0, handicapes: 0 }).ok, false); });
}
{
  const k = await K("/remboursement-maison-neuve"), M = k.M;
  t("maison neuve : TPS 36 % jusqu'à 350 000 $ (300 000 $ = 5 400 $), dégressif ensuite (400 000 $ = 3 150 $), nul à 450 000 $", () => { near(k.calcul({ prix: 300000 }).rhn, 5400, 1e-6, "300k"); near(k.calcul({ prix: 350000 }).rhn, 6300, 1e-6, "350k"); near(k.calcul({ prix: 400000 }).rhn, 3150, 1e-6, "400k"); assert.equal(k.calcul({ prix: 450000 }).rhn, 0); assert.equal(k.calcul({ prix: 900000 }).rhn, 0); });
  t("maison neuve : première habitation = toute la TPS jusqu'à 1 M$ (50 000 $), 25 000 $ à 1,25 M$ (exemple de l'ARC), rien à 1,5 M$", () => { near(k.calcul({ prix: 500000, premiere: true }).premiere, 25000, 1e-6, "500k"); near(k.calcul({ prix: 1000000, premiere: true }).premiere, 50000, 1e-6, "1M"); near(k.calcul({ prix: 1250000, premiere: true }).premiere, 25000, 1e-6, "1,25M"); assert.equal(k.calcul({ prix: 1500000, premiere: true }).premiere, 0); near(k.calcul({ prix: 400000, premiere: true }).federal, 20000, 1e-6, "tout le TPS, jamais plus"); });
  t("maison neuve : TVQ 50 % jusqu'à 200 000 $ (9 975 $), dégressive, nulle à 300 000 $ ; la valeur marchande sert aux seuils, le prix aux taxes", () => { near(k.calcul({ prix: 200000 }).quebec, 9975, 1e-6, "200k"); near(k.calcul({ prix: 250000 }).quebec, 4987.5, 1e-6, "250k"); assert.equal(k.calcul({ prix: 300000 }).quebec, 0); assert.equal(k.calcul({ prix: 150000, valeur: 320000 }).quebec, 0); near(k.calcul({ prix: 150000, valeur: 320000 }).tvq, 14962.5, 1e-6, "TVQ sur le prix"); });
  t("maison neuve : jamais plus remboursé que payé ; les remboursements ne croissent pas avec le prix au-delà des seuils", () => { for (let p = 1000; p <= 2000000; p += 7919) { for (const premiere of [false, true]) { const r = k.calcul({ prix: p, premiere }); assert.ok(r.federal <= r.tps + 0.01 && r.quebec <= r.tvq / 2 + 0.01 && r.net >= -0.01 && r.quebec <= M.tvq.maximum + 1e-6 && r.rhn <= M.tps.rhn.maximum + 1e-6, "p=" + p); } } assert.equal(k.calcul({ prix: 0 }).ok, false); });
}
{
  const k = await K("/fuseaux-horaires"), c = (j, h, d, v) => k.convertir({ jour: j, heure: h, depart: d, villes: v });
  t("fuseaux : Montréal 14 h = Paris 20 h en novembre (UTC−5 / UTC+1), 20 h en juillet (UTC−4 / UTC+2), mais 19 h entre le 8 et le 29 mars (les États-Unis et le Canada ont changé, pas l'Europe)", () => { assert.equal(c("2026-11-12", "14:00", "montreal", ["paris"]).lignes[0].heure, "20:00"); assert.equal(c("2026-07-15", "14:00", "montreal", ["paris"]).lignes[0].heure, "20:00"); assert.equal(c("2026-03-20", "14:00", "montreal", ["paris"]).lignes[0].heure, "19:00"); assert.equal(c("2026-03-20", "14:00", "montreal", ["paris"]).lignes[0].avancee, false); assert.equal(c("2026-03-20", "14:00", "montreal", ["paris"]).depart.avancee, true); });
  t("fuseaux : jour d'après et veille, demi-heures (Saint-Jean, Mumbai), pas d'heure avancée (Phoenix, Tokyo), hémisphère sud (Sydney)", () => { const r = c("2026-11-12", "14:00", "montreal", ["tokyo", "saint-jean", "mumbai", "phoenix", "sydney", "honolulu"]).lignes, p = (id) => r.find((x) => x.id === id); assert.deepEqual([p("tokyo").jour, p("tokyo").heure, p("tokyo").deltaJour], ["2026-11-13", "04:00", 1]); assert.equal(p("saint-jean").heure, "15:30"); assert.equal(p("mumbai").heure, "00:30"); assert.equal(p("phoenix").heure, "12:00"); assert.equal(p("phoenix").avancee, false); assert.equal(p("sydney").avancee, true); assert.equal(p("honolulu").heure, "09:00"); assert.equal(c("2026-11-12", "01:00", "tokyo", ["montreal"]).lignes[0].deltaJour, -1); });
  t("fuseaux : heure qui n'existe pas (8 mars 2026, 2 h 30 à Montréal) et heure répétée (1er novembre, 1 h 30)", () => { const a = c("2026-03-08", "02:30", "montreal", ["paris"]); assert.equal(a.existe, false); assert.equal(a.depart.heure, "03:30"); const b = c("2026-11-01", "01:30", "montreal", ["paris"]); assert.equal(b.repete, true); assert.equal(b.lignes[0].heure, "06:30", "première occurrence (heure avancée)"); assert.equal(c("2026-11-01", "03:30", "montreal", ["paris"]).repete, false); });
  t("fuseaux : aller-retour sur 3 000 combinaisons de villes, dates et heures (hors heures qui n'existent pas)", () => { const V = k.VILLES; let g = 11, vus = 0; for (let i = 0; i < 3000; i++) { g = (g * 48271) % 2147483647; const a = V[g % V.length], b = V[Math.floor(g / 97) % V.length], mois = 1 + (Math.floor(g / 7919) % 12), jour = 1 + (Math.floor(g / 104729) % 28), h = String(Math.floor(g / 1299709) % 24).padStart(2, "0") + ":" + ["00", "15", "30", "45"][Math.floor(g / 15485863) % 4], d = `2026-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`; const r = c(d, h, a.id, [b.id]); if (!r.ok || !r.existe || r.repete) continue; const x = r.lignes[0], back = c(x.jour, x.heure, b.id, [a.id]); if (!back.existe || back.repete) continue; assert.equal(back.lignes[0].jour + " " + back.lignes[0].heure, d + " " + h, `${a.id} → ${b.id} ${d} ${h}`); vus++; } assert.ok(vus > 2000, "cas vérifiés : " + vus); });
  t("fuseaux : fenêtres communes (Montréal et Paris en juillet : 8 h à 11 h 30), villes inconnues refusées, décalages étiquetés", () => { assert.deepEqual([k.fenetres({ jour: "2026-07-15", depart: "montreal", villes: ["paris"] })[0], k.fenetres({ jour: "2026-07-15", depart: "montreal", villes: ["paris"] }).slice(-1)[0]], ["08:00", "11:30"]); assert.deepEqual(k.fenetres({ jour: "2026-07-15", depart: "montreal", villes: ["tokyo"] }), []); assert.equal(c("2026-01-01", "10:00", "nulle-part", ["paris"]).ok, false); assert.equal(c("2026-01-01", "10:00", "paris", ["nulle-part"]).ok, false); assert.equal(c("2026-02-30", "10:00", "paris", ["montreal"]).ok, false); assert.equal(k.etiquette(-210), "UTC−3:30"); assert.equal(k.etiquette(60), "UTC+1"); assert.ok(new Set(k.VILLES.map((v) => v.id)).size === k.VILLES.length); for (const v of k.VILLES) assert.ok(Number.isFinite(k.decalage(Date.UTC(2026, 0, 1), v.tz)), v.tz); });
}
console.log(`\n${n} contrôles passés`);
