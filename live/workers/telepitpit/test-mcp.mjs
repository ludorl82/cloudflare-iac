// Tests du serveur MCP et du module d'IMC : `node live/workers/telepitpit/test-mcp.mjs`
// Assemble le Worker comme Terraform (concaténation) et l'appelle par fetch(), comme Cloudflare.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { source } from "./assemble.mjs";

const dir = mkdtempSync(join(tmpdir(), "telepitpit-mcp-"));
writeFileSync(join(dir, "worker.mjs"), source());
const worker = (await import(pathToFileURL(join(dir, "worker.mjs")).href)).default;

let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };
const post = (corps, env, entetes = {}) =>
  worker.fetch(new Request("https://tu.pitonnes.ca/mcp", { method: "POST", headers: { "Content-Type": "application/json", ...entetes }, body: typeof corps === "string" ? corps : JSON.stringify(corps) }), env);
const rpc = async (method, params, id = 1) => (await post({ jsonrpc: "2.0", id, method, params })).json();
const appeler = async (args) => (await rpc("tools/call", { name: "calculer_imc", arguments: args })).result;

// --- Le module pur, tel que la page l'insère ---
const IMC = new Function("return (" + source().match(/function imcModule\(\) \{[\s\S]*?\n\}\n/)[0] + ")()")();
await t("module : valeurs de référence (métrique)", () => {
  const r = IMC.calculer({ systeme: "metrique", taille: 170, poids: 70 });
  assert.equal(r.ok, true); assert.equal(r.imc.toFixed(1), "24.2"); assert.equal(r.categorie, "Poids normal");
});
await t("module : bornes des catégories", () => {
  const cat = (p) => IMC.calculer({ systeme: "metrique", taille: 100, poids: p }).categorie; // IMC = poids/1
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 18.4 }).categorie, "Insuffisance pondérale");
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 18.5 }).categorie, "Poids normal");
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 25 }).categorie, "Embonpoint");
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 30 }).categorie, "Obésité, classe I");
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 35 }).categorie, "Obésité, classe II");
  assert.equal(IMC.calculer({ systeme: "metrique", taille: 100, poids: 40 }).categorie, "Obésité, classe III");
});
await t("module : impérial équivaut au métrique", () => {
  const a = IMC.calculer({ systeme: "imperial", pieds: 5, pouces: 7, poids: 154 }); // 170,18 cm, 69,85 kg
  const b = IMC.calculer({ systeme: "metrique", taille: 170.18, poids: 154 * 0.45359237 });
  assert.ok(Math.abs(a.imc - b.imc) < 1e-9);
});
await t("module : hors limites et valeurs absurdes refusées", () => {
  for (const e of [{ systeme: "metrique", taille: 40, poids: 70 }, { systeme: "metrique", taille: 270, poids: 70 }, { systeme: "metrique", taille: 170, poids: 1 }, { systeme: "metrique", taille: 170, poids: 501 }, { systeme: "metrique", taille: NaN, poids: 70 }, { systeme: "metrique", poids: 70 }, { systeme: "imperial", pieds: 0, pouces: 0, poids: 150 }])
    assert.equal(IMC.calculer(e).ok, false, JSON.stringify(e));
});

// --- La page /imc : même comportement, même module (DOM simulé) ---
await t("page /imc : insère le module, et le formulaire donne les mêmes résultats qu'avant", async () => {
  const html = await (await worker.fetch(new Request("https://tu.pitonnes.ca/imc"))).text();
  assert.ok(html.includes("function imcModule()"));
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const els = {}, el = (id) => els[id] ??= { id, value: "", hidden: false, textContent: "", className: "", children: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); }, scrollIntoView() {} };
  const document = { getElementById: el, createElement: () => el("_" + Math.random()) };
  new Function("document", script)(document);
  const envoyer = (valeurs) => { for (const [k, v] of Object.entries(valeurs)) el(k).value = v; el("f").onsubmit({ preventDefault() {} }); };
  envoyer({ cm: "170", kg: "70" });
  assert.equal(el("v").textContent, "IMC 24,2"); assert.equal(el("c").textContent, "Poids normal"); assert.equal(el("out").hidden, false);
  assert.equal(el("r1").className, "on"); assert.equal(el("r0").className, "");
  el("ui").onclick(); envoyer({ ft: "5", in: "7", lb: "154" });
  assert.equal(el("v").textContent, "IMC 24,1"); // 5 pi 7 po = 170,18 cm ; 154 lb = 69,85 kg
  envoyer({ ft: "5", in: "7", lb: "9999" });
  assert.equal(el("out").hidden, true); assert.match(el("err").textContent, /hors limites/);
  el("um").onclick(); envoyer({ cm: "170,5", kg: "70,5" }); // virgule décimale : 70,5 / 1,705² = 24,25
  assert.equal(el("v").textContent, "IMC 24,3");
});
await t("page /imc : CSP inchangée (aucune connexion sortante)", async () => {
  const r = await worker.fetch(new Request("https://tu.pitonnes.ca/imc"));
  assert.match(r.headers.get("content-security-policy"), /default-src 'none'.*connect-src 'none'/);
  assert.doesNotMatch(await r.text(), /\bfetch\s*\(|XMLHttpRequest|WebSocket/);
});

// --- Le protocole ---
await t("initialize : version négociée, outils annoncés, sans session", async () => {
  const r = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
  assert.equal(r.status, 200); assert.equal(r.headers.get("mcp-session-id"), null);
  const j = await r.json(); assert.equal(j.result.protocolVersion, "2025-03-26"); assert.ok(j.result.capabilities.tools); assert.equal(j.result.serverInfo.name, "telepitpit");
  assert.equal((await rpc("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-06-18");
});
await t("notification : 202 sans corps ; ping : {}", async () => {
  const r = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(r.status, 202); assert.equal(await r.text(), "");
  assert.deepEqual((await rpc("ping")).result, {});
});
await t("tools/list : calculer_imc, description française, schéma, lecture seule", async () => {
  const [o] = (await rpc("tools/list")).result.tools;
  assert.equal(o.name, "calculer_imc"); assert.match(o.description, /indice de masse corporelle/); assert.match(o.description, /avis médical/);
  assert.deepEqual(o.inputSchema.required, ["systeme", "poids"]); assert.equal(o.annotations.readOnlyHint, true);
});
await t("calculer_imc : métrique, impérial, avertissement, résultat structuré", async () => {
  let r = await appeler({ systeme: "metrique", poids: 70, taille_cm: 170 });
  assert.equal(r.isError, false); assert.match(r.content[0].text, /^IMC 24,2 : Poids normal \(18,5 à 24,9\)\./); assert.match(r.content[0].text, /pas un avis médical/);
  assert.equal(r.structuredContent.imc, 24.2); assert.equal(r.structuredContent.categorie, "Poids normal");
  r = await appeler({ systeme: "imperial", poids: 154, pieds: 5, pouces: 7 });
  assert.match(r.content[0].text, /^IMC 24,1 : Poids normal/);
  r = await appeler({ systeme: "imperial", poids: 200, pieds: 6 }); // pouces absents = 0
  assert.match(r.content[0].text, /^IMC 27,1 : Embonpoint/);
});
await t("calculer_imc : erreurs d'usage rendues à l'outil (isError), pas des plantages", async () => {
  for (const a of [{ systeme: "metrique", poids: 70 }, { systeme: "metrique", poids: "70", taille_cm: 170 }, { systeme: "metrique", poids: 70, taille_cm: 17 }, { systeme: "imperial", poids: 150 }, { systeme: "x", poids: 1 }, {}]) {
    const r = await appeler(a); assert.equal(r.isError, true, JSON.stringify(a)); assert.ok(r.content[0].text.length > 5);
  }
});
await t("erreurs de protocole : méthode, outil inconnus, JSON invalide, message invalide", async () => {
  assert.equal((await rpc("resources/list")).error.code, -32601);
  assert.equal((await rpc("tools/call", { name: "nope" })).error.code, -32602);
  const r = await post("{pas du json"); assert.equal(r.status, 400); assert.equal((await r.json()).error.code, -32700);
  assert.equal((await (await post({ id: 1 })).json()).error.code, -32600);
});
await t("lot JSON-RPC (2025-03-26) : réponses seulement pour les requêtes", async () => {
  const j = await (await post([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 2, method: "ping" }])).json();
  assert.equal(j.length, 2);
  assert.equal((await post([])).status, 400);
  assert.equal((await post(Array.from({ length: 11 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "ping" })))).status, 400);
});

// --- Lot 1 : six outils de plus (taxe de bienvenue, voiture, frais de garde, CELI, partage, dates) ---
const outil = async (nom, args) => (await rpc("tools/call", { name: nom, arguments: args })).result;
await t("tools/list : chaque outil a une description française, un schéma objet, additionalProperties false, lecture seule", async () => {
  const L = (await rpc("tools/list")).result.tools, noms = L.map((o) => o.name);
  for (const x of ["calculer_imc", "calculer_taxe_de_bienvenue", "comparer_voiture_electrique_essence", "comparer_frais_de_garde", "calculer_droits_celi", "partager_facture", "calculer_dates"]) assert.ok(noms.includes(x), x);
  assert.equal(new Set(noms).size, noms.length);
  for (const o of L) { assert.match(o.name, /^[a-z_]+$/); assert.ok(o.description.length > 80, o.name); assert.equal(o.inputSchema.type, "object"); assert.equal(o.inputSchema.additionalProperties, false, o.name); assert.equal(o.annotations.readOnlyHint, true); for (const r of o.inputSchema.required || []) assert.ok(r in o.inputSchema.properties, o.name + " : requis inconnu " + r); }
});
// Chiffres de 2026 pour la taxe de bienvenue : ignorés quand la mise à jour annuelle a retiré l'exercice 2026 de la table.
const fichierTable = (f) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), f), "utf8");
const B26 = /\n    2026: \{/.test(fichierTable("bienvenue-tables.js")), L26 = /annee: 2026,/.test(fichierTable("tal-tables.js")), R26 = /annee: 2026,/.test(fichierTable("rqap-tables.js")), AE26 = /annee: 2026,/.test(fichierTable("ae-tables.js")), EN26 = /periode: "juillet 2026 à juin 2027"/.test(fichierTable("enfants-tables.js"));
const sauf = (ok) => (ok ? t : async (nom) => console.log("--  " + nom + " (chiffres de 2026, ignoré pour les tables de cette année)"));
await (B26 ? t : async (nom) => console.log("--  " + nom + " (chiffres de 2026, ignoré pour les tables de cette année)"))("calculer_taxe_de_bienvenue : Montréal, base, première habitation, refus", async () => {
  let r = await outil("calculer_taxe_de_bienvenue", { prix: 450000, ville: "montreal", annee: 2026 });
  assert.equal(r.isError, false); assert.match(r.content[0].text, /4 860,50 \$/); assert.equal(r.structuredContent.droit, 4860.5); assert.equal(r.structuredContent.tranches.length, 3);
  r = await outil("calculer_taxe_de_bienvenue", { prix: 6000, premiere: true, annee: 2026 }); assert.equal(r.structuredContent.credit, 30);
  for (const a of [{}, { prix: -1 }, { prix: "x" }, { prix: 1, ville: "paris" }, { prix: 1, ville: "montreal", annee: 2027 }, { prix: 1, annee: 2.5 }, { prix: 1, premiere: "oui" }]) assert.equal((await outil("calculer_taxe_de_bienvenue", a)).isError, true, JSON.stringify(a));
});
await t("comparer_voiture_electrique_essence : économie, amortissement, refus", async () => {
  const r = await outil("comparer_voiture_electrique_essence", { distance_km: 15000, essence_l100: 8.5, prix_litre: 1.75, elec_kwh100: 18, prix_kwh_cents: 10, surcout: 10000 });
  assert.equal(r.isError, false); assert.equal(r.structuredContent.essence100, 14.88); assert.equal(r.structuredContent.economieAn, 1920.82); assert.ok(r.structuredContent.anneesAmortissement > 5 && r.structuredContent.anneesAmortissement < 5.3);
  for (const a of [{}, { distance_km: 1, essence_l100: 0, prix_litre: 1, elec_kwh100: 18 }, { distance_km: "1", essence_l100: 8, prix_litre: 1, elec_kwh100: 18 }]) assert.equal((await outil("comparer_voiture_electrique_essence", a)).isError, true);
});
await t("comparer_frais_de_garde : crédit, CPE, refus", async () => {
  const g = await outil("comparer_frais_de_garde", { revenu: 85000, frais: 9000 });
  assert.equal(g.isError, false); assert.ok(g.structuredContent.credit > 0 && g.structuredContent.credit <= 9000); assert.equal(g.structuredContent.coutNetNonSubventionne + g.structuredContent.credit, 9000); assert.ok(g.structuredContent.coutCpe > 1000);
  for (const a of [{ revenu: 1 }, { revenu: 1, frais: 1, enfants_moins_7: 0 }, { revenu: 1, frais: 1, jours: 0 }]) assert.equal((await outil("comparer_frais_de_garde", a)).isError, true, JSON.stringify(a));
});
await t("calculer_droits_celi : CELI et CELIAPP, refus", async () => {
  let r = await outil("calculer_droits_celi", { naissance: 1990, cotise: 50000, retraits_avant: 5000, annee: 2026 });
  assert.equal(r.isError, false); assert.equal(r.structuredContent.disponibles, 64000); assert.equal(r.structuredContent.depuis, 2009);
  r = await outil("calculer_droits_celi", { produit: "celiapp", ouverture: 2024, cotise: 8000, annee: 2026 }); assert.equal(r.structuredContent.disponibles, 16000);
  for (const a of [{}, { naissance: 2100, annee: 2026 }, { produit: "celiapp" }, { produit: "celiapp", ouverture: 2020, annee: 2026 }, { produit: "autre", naissance: 1990 }, { naissance: 1990, cotise: -1 }]) assert.equal((await outil("calculer_droits_celi", a)).isError, true, JSON.stringify(a));
});
await t("partager_facture : virements minimaux, soldes, refus", async () => {
  const r = await outil("partager_facture", { personnes: [{ nom: "A", paye: 120 }, { nom: "B", paye: 0 }, { nom: "C", paye: 0 }, { nom: "D", paye: 0 }] });
  assert.equal(r.isError, false); assert.equal(r.structuredContent.virements.length, 3); assert.ok(r.structuredContent.virements.every((v) => v.a === "A" && v.montant === 30)); assert.match(r.content[0].text, /Virements \(3\)/);
  for (const a of [{}, { personnes: [{ nom: "A", paye: 5 }] }, { personnes: [{ nom: "A", paye: 0 }, { nom: "B", paye: 0 }] }, { personnes: "x" }, { personnes: [{ nom: "A", paye: -5 }, { nom: "B", paye: 1 }] }, { personnes: Array.from({ length: 17 }, (_, i) => ({ nom: "p" + i, paye: 1 })) }]) assert.equal((await outil("partager_facture", a)).isError, true, JSON.stringify(a).slice(0, 80));
});
await t("calculer_dates : âge, écart, ajout, refus", async () => {
  let r = await outil("calculer_dates", { mode: "age", date: "1990-05-15", date2: "2026-11-12" }); assert.equal(r.isError, false); assert.deepEqual([r.structuredContent.ans, r.structuredContent.mois, r.structuredContent.jours], [36, 5, 28]);
  r = await outil("calculer_dates", { mode: "entre", date: "2026-01-01", date2: "2026-12-31" }); assert.equal(r.structuredContent.jours, 364);
  r = await outil("calculer_dates", { mode: "ajouter", date: "2026-01-31", nombre: 1, unite: "mois" }); assert.equal(r.structuredContent.date, "2026-02-28");
  for (const a of [{}, { mode: "age" }, { mode: "age", date: "2026-02-30" }, { mode: "entre", date: "2026-01-01" }, { mode: "ajouter", date: "2026-01-01" }, { mode: "ajouter", date: "2026-01-01", nombre: 1.5 }, { mode: "ajouter", date: "2026-01-01", nombre: 5, unite: "siecles" }, { mode: "age", date: "1800-01-01" }]) assert.equal((await outil("calculer_dates", a)).isError, true, JSON.stringify(a));
});

// --- Lot 2 : six outils de plus (loyer, RQAP, assurance-emploi, allocations pour enfants, maison neuve, fuseaux) ---
await t("tools/list : les vingt outils sont là, avec leurs schémas", async () => {
  const L = (await rpc("tools/list")).result.tools, noms = L.map((o) => o.name);
  for (const x of ["calculer_augmentation_loyer", "calculer_rqap", "calculer_assurance_emploi", "calculer_allocations_enfants", "calculer_remboursement_maison_neuve", "convertir_heure_reunion", "calculer_vacances_feries", "calculer_capacite_emprunt", "rembourser_carte_de_credit", "comparer_chauffage_thermopompe_plinthes", "calculer_interets_composes", "calculer_temperature_ressentie", "calculer_delais_bail"]) assert.ok(noms.includes(x), x);
  assert.equal(L.length, 20); assert.equal(new Set(noms).size, 20);
  for (const o of L) { assert.ok(o.description.length > 80, o.name); assert.equal(o.inputSchema.additionalProperties, false, o.name); for (const r of o.inputSchema.required || []) assert.ok(r in o.inputSchema.properties, o.name + " : requis inconnu " + r); }
});
await sauf(L26)("calculer_augmentation_loyer : base, taxes, immobilisations, refus", async () => {
  const r = await outil("calculer_augmentation_loyer", { loyer: 950, taxes_avant: 10000, taxes_apres: 11000, immobilisations: 20000, logements: 4 });
  assert.equal(r.isError, false); assert.equal(r.structuredContent.nouveauLoyer, 1014.66); assert.equal(r.structuredContent.base, 29.45); assert.match(r.content[0].text, /Estimation, pas le calcul officiel du TAL/);
  for (const a of [{}, { loyer: 0 }, { loyer: 900, services: 5000 }, { loyer: 900, bail: 1999 }, { loyer: 900, logements: 1.5 }, { loyer: "900" }]) assert.equal((await outil("calculer_augmentation_loyer", a)).isError, true, JSON.stringify(a));
});
await sauf(R26)("calculer_rqap : régime de base et particulier, refus", async () => {
  let r = await outil("calculer_rqap", { revenu: 65000 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.total, 39062.5); assert.equal(r.structuredContent.semaines, 50);
  r = await outil("calculer_rqap", { revenu: 65000, regime: "particulier", parent: "autre" }); assert.equal(r.structuredContent.total, 26250);
  for (const a of [{}, { revenu: 1000 }, { revenu: 50000, regime: "x" }, { revenu: 50000, semaines_parentales: 99 }, { revenu: 50000, parent: "tiers" }]) assert.equal((await outil("calculer_rqap", a)).isError, true, JSON.stringify(a));
});
await sauf(AE26)("calculer_assurance_emploi : plafond, périodes, refus", async () => {
  assert.equal((await outil("calculer_assurance_emploi", { remuneration: 55000 })).structuredContent.prestationHebdo, 582);
  const r = await outil("calculer_assurance_emploi", { remuneration: 1500, periode: "hebdomadaire" }); assert.equal(r.structuredContent.prestationHebdo, 729); assert.equal(r.structuredContent.plafonnee, true);
  for (const a of [{}, { remuneration: -1 }, { remuneration: 5, periode: "mensuel" }]) assert.equal((await outil("calculer_assurance_emploi", a)).isError, true);
});
await sauf(EN26)("calculer_allocations_enfants : ACE et Allocation famille, refus", async () => {
  let r = await outil("calculer_allocations_enfants", { programme: "ace", revenu: 60000, enfants_moins_6: 2 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.annuel, 13376);
  r = await outil("calculer_allocations_enfants", { programme: "allocation_famille", revenu: 75000, enfants: 2, enfants_4_16: 1 }); assert.equal(r.structuredContent.scolaire, 127); assert.ok(r.structuredContent.total > 5000);
  for (const a of [{}, { programme: "ace" }, { programme: "ace", revenu: 1 }, { programme: "autre", revenu: 1 }, { programme: "allocation_famille", revenu: 1, enfants: 1, enfants_4_16: 5 }, { programme: "allocation_famille", revenu: 1 }]) assert.equal((await outil("calculer_allocations_enfants", a)).isError, true, JSON.stringify(a));
});
await t("calculer_remboursement_maison_neuve : TPS, première habitation, TVQ, refus", async () => {
  let r = await outil("calculer_remboursement_maison_neuve", { prix: 300000 }); assert.equal(r.structuredContent.remboursementTpsTotal, 5400); assert.equal(r.structuredContent.remboursementTvq, 0);
  r = await outil("calculer_remboursement_maison_neuve", { prix: 1250000, premiere: true }); assert.equal(r.structuredContent.remboursementPremiereHabitation, 25000);
  r = await outil("calculer_remboursement_maison_neuve", { prix: 180000 }); assert.equal(r.structuredContent.remboursementTvq, 8977.5);
  for (const a of [{}, { prix: 0 }, { prix: 1, premiere: "oui" }, { prix: 1, valeur: -5 }]) assert.equal((await outil("calculer_remboursement_maison_neuve", a)).isError, true, JSON.stringify(a));
});
await t("convertir_heure_reunion : villes, heure avancée, fenêtres, refus", async () => {
  const r = await outil("convertir_heure_reunion", { date: "2026-07-15", heure: "09:00", ville_depart: "montreal", villes: ["paris", "tokyo"] });
  assert.equal(r.isError, false); assert.equal(r.structuredContent.villes[0].heure, "15:00"); assert.equal(r.structuredContent.villes[0].heureAvancee, true); assert.equal(r.structuredContent.villes[1].heure, "22:00"); assert.match(r.content[0].text, /UTC\+2 heure avancée/);
  const n = await outil("convertir_heure_reunion", { date: "2026-11-12", heure: "14:00", ville_depart: "montreal", villes: ["paris"] }); assert.equal(n.structuredContent.villes[0].heure, "20:00"); assert.equal(n.structuredContent.villes[0].decalageMinutes, 60);
  for (const a of [{}, { heure: "14:00", ville_depart: "montreal" }, { heure: "25:00", ville_depart: "montreal", villes: ["paris"] }, { heure: "14:00", ville_depart: "nulle", villes: ["paris"] }, { heure: "14:00", ville_depart: "montreal", villes: [] }, { heure: "14:00", ville_depart: "montreal", villes: ["a", "b", "c", "d", "e"] }, { date: "2026-02-30", heure: "14:00", ville_depart: "montreal", villes: ["paris"] }]) assert.equal((await outil("convertir_heure_reunion", a)).isError, true, JSON.stringify(a).slice(0, 80));
});

// --- Garde-fous ---
await t("calculer_vacances_feries : 6 %, moins d'un an, férié, liste des jours fériés, refus", async () => {
  let r = await outil("calculer_vacances_feries", { quoi: "vacances", salaire: 52000, service: "3plus" }); assert.equal(r.isError, false); assert.equal(r.structuredContent.indemnite, 3120); assert.equal(r.structuredContent.semaines, 3); assert.equal(r.structuredContent.taux, 0.06);
  r = await outil("calculer_vacances_feries", { quoi: "vacances", salaire: 52000, service: "moins1", mois_service: 7 }); assert.equal(r.structuredContent.jours, 7); assert.equal(r.structuredContent.indemnite, 2080);
  r = await outil("calculer_vacances_feries", { quoi: "ferie", salaire_4_semaines: 3200 }); assert.equal(r.structuredContent.indemnite, 160);
  r = await outil("calculer_vacances_feries", { quoi: "liste_feries", annee: 2026 }); assert.equal(r.structuredContent.feries.length, 8); assert.equal(r.structuredContent.feries[1].date, "2026-04-03"); assert.equal(r.structuredContent.feries[1].alt, "2026-04-06"); assert.equal(r.structuredContent.feries[2].date, "2026-05-18"); assert.match(r.content[0].text, /lundi de Pâques/);
  for (const a of [{}, { quoi: "x" }, { quoi: "vacances" }, { quoi: "vacances", salaire: -1 }, { quoi: "vacances", salaire: 1, service: "x" }, { quoi: "vacances", salaire: 1, service: "moins1", mois_service: 12 }, { quoi: "ferie" }, { quoi: "liste_feries", annee: 1800 }, { quoi: "liste_feries", annee: 2026.5 }]) assert.equal((await outil("calculer_vacances_feries", a)).isError, true, JSON.stringify(a));
});
await t("calculer_capacite_emprunt : ABD, prime, mise de fonds, ratios dépassés, refus", async () => {
  let r = await outil("calculer_capacite_emprunt", { revenu: 120000, dettes: 400, mise_de_fonds: 60000, taux: 4.5 }); assert.equal(r.isError, false);
  assert.equal(r.structuredContent.prix, 566800); assert.equal(r.structuredContent.limite, "ABD"); assert.equal(r.structuredContent.tauxQualification, 0.065); assert.equal(r.structuredContent.prime, 15710.8); assert.match(r.content[0].text, /Estimation/);
  r = await outil("calculer_capacite_emprunt", { revenu: 40000, dettes: 1500, mise_de_fonds: 10000, taux: 5 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.prix, 0);
  r = await outil("calculer_capacite_emprunt", { revenu: 120000, mise_de_fonds: 200000, taux: 1 }); assert.equal(r.structuredContent.tauxQualification, 0.0525);
  for (const a of [{}, { revenu: 0, mise_de_fonds: 1, taux: 5 }, { revenu: 1000, mise_de_fonds: -1, taux: 5 }, { revenu: 1000, mise_de_fonds: 1, taux: 40 }, { revenu: 1000, mise_de_fonds: 1, taux: 5, amortissement: 3 }, { revenu: "1000", mise_de_fonds: 1, taux: 5 }]) assert.equal((await outil("calculer_capacite_emprunt", a)).isError, true, JSON.stringify(a));
});
await t("rembourser_carte_de_credit : minimum, paiement fixe, jamais remboursé, refus", async () => {
  let r = await outil("rembourser_carte_de_credit", { solde: 5000, taux: 19.99, paiement: 200 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.fixe.mois, 33); assert.equal(r.structuredContent.fixe.interets, 1521.02); assert.equal(r.structuredContent.minimum.mois, 251);
  r = await outil("rembourser_carte_de_credit", { solde: 5000, taux: 19.99, paiement: 80 }); assert.equal(r.structuredContent.fixe.jamais, true); assert.match(r.content[0].text, /jamais remboursé/);
  r = await outil("rembourser_carte_de_credit", { solde: 1000 }); assert.equal(r.structuredContent.fixe, null); assert.ok(r.structuredContent.minimum.mois > 12);
  for (const a of [{}, { solde: 0 }, { solde: 100, taux: 101 }, { solde: 100, paiement: 0 }, { solde: 100, pourcentage_minimum: 150 }, { solde: "100" }]) assert.equal((await outil("rembourser_carte_de_credit", a)).isError, true, JSON.stringify(a));
});
await sauf(/entreEnVigueur: "2026-04-01"/.test(fichierTable("tarif-electricite.js")))("comparer_chauffage_thermopompe_plinthes : économie, amortissement, refus", async () => {
  let r = await outil("comparer_chauffage_thermopompe_plinthes", { chauffage_kwh: 12000, autres_kwh: 6000, installation: 4000 }); assert.equal(r.isError, false);
  assert.equal(r.structuredContent.plinthes, 1134.13); assert.equal(r.structuredContent.thermopompe, 506.87); assert.equal(r.structuredContent.economie, 627.26); assert.equal(r.structuredContent.annees, 6.4);
  for (const a of [{}, { chauffage_kwh: 0 }, { chauffage_kwh: 100, cop: 0.5 }, { chauffage_kwh: 100, part_thermopompe: 120 }, { chauffage_kwh: 100, taxes: "oui" }]) assert.equal((await outil("comparer_chauffage_thermopompe_plinthes", a)).isError, true, JSON.stringify(a));
});
await t("calculer_interets_composes : avenir, versement, durée, objectif déjà atteint, refus", async () => {
  let r = await outil("calculer_interets_composes", { quoi: "avenir", capital: 10000, versement: 200, taux: 5, annees: 20 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.final, 109333.14); assert.equal(r.structuredContent.verse, 58000); assert.equal(r.structuredContent.annuel.length, 20);
  r = await outil("calculer_interets_composes", { quoi: "avenir", capital: 1000, taux: 0, annees: 5 }); assert.equal(r.structuredContent.final, 1000);
  r = await outil("calculer_interets_composes", { quoi: "versement", objectif: 100000, taux: 5, annees: 20 }); assert.equal(r.structuredContent.versement, 243.29);
  r = await outil("calculer_interets_composes", { quoi: "versement", objectif: 1000, capital: 5000, taux: 5, annees: 5 }); assert.equal(r.structuredContent.atteint, true);
  r = await outil("calculer_interets_composes", { quoi: "duree", objectif: 100000, capital: 5000, versement: 300, taux: 5 }); assert.equal(r.structuredContent.periodes, 194); assert.match(r.content[0].text, /194 versements/);
  r = await outil("calculer_interets_composes", { quoi: "duree", objectif: 100000, taux: 0 }); assert.equal(r.structuredContent.jamais, true);
  for (const a of [{}, { quoi: "avenir", taux: 5 }, { quoi: "avenir", taux: 5, annees: 0 }, { quoi: "avenir", taux: 120, annees: 5 }, { quoi: "versement", taux: 5, annees: 5 }, { quoi: "avenir", taux: 5, annees: 5, composition: 7 }, { quoi: "avenir", taux: 5, annees: 5, versements_par_annee: 13 }, { quoi: "duree", taux: 5 }, { quoi: "x", taux: 5 }]) assert.equal((await outil("calculer_interets_composes", a)).isError, true, JSON.stringify(a));
});
await t("calculer_temperature_ressentie : facteur éolien, humidex (point de rosée ou humidité), refus", async () => {
  let r = await outil("calculer_temperature_ressentie", { quoi: "facteur_eolien", temperature_c: -20, vent_kmh: 30 }); assert.equal(r.isError, false); assert.equal(r.structuredContent.facteurEolien, -33); assert.equal(r.structuredContent.categorie, "risque élevé"); assert.match(r.content[0].text, /−33/);
  r = await outil("calculer_temperature_ressentie", { quoi: "humidex", temperature_c: 30, point_de_rosee_c: 15 }); assert.equal(r.structuredContent.humidex, 34); assert.equal(r.structuredContent.affiche, true);
  r = await outil("calculer_temperature_ressentie", { quoi: "humidex", temperature_c: 30, humidite_pct: 60 }); assert.equal(r.structuredContent.humidex, 39); assert.equal(r.structuredContent.pointDeRosee, 21.4);
  for (const a of [{}, { quoi: "facteur_eolien", temperature_c: 5, vent_kmh: 10 }, { quoi: "facteur_eolien", temperature_c: -5 }, { quoi: "facteur_eolien", temperature_c: -5, vent_kmh: 500 }, { quoi: "humidex", temperature_c: 30 }, { quoi: "humidex", temperature_c: 20, point_de_rosee_c: 25 }, { quoi: "humidex", temperature_c: 30, humidite_pct: 0 }, { quoi: "humidex", temperature_c: "30", humidite_pct: 50 }]) assert.equal((await outil("calculer_temperature_ressentie", a)).isError, true, JSON.stringify(a));
});
await t("calculer_delais_bail : fenêtre de l'avis, réponse, Tribunal, locataire, refus", async () => {
  let r = await outil("calculer_delais_bail", { quoi: "avis", type_bail: "long", date: "2027-06-30", aujourdhui: "2027-02-10" }); assert.equal(r.isError, false); assert.deepEqual([r.structuredContent.tot, r.structuredContent.tard, r.structuredContent.statut], ["2027-01-01", "2027-03-31", "dans"]); assert.match(r.content[0].text, /pas un conseil juridique/);
  r = await outil("calculer_delais_bail", { quoi: "avis", type_bail: "chambre", date: "2026-12-31" }); assert.deepEqual([r.structuredContent.tot, r.structuredContent.tard], ["2026-12-12", "2026-12-21"]);
  r = await outil("calculer_delais_bail", { quoi: "avis", qui: "locataire", type_bail: "indetermine", date: "2026-05-30" }); assert.deepEqual([r.structuredContent.tot, r.structuredContent.tard], ["2026-03-30", "2026-04-29"]); assert.match(r.content[0].text, /non-reconduction/);
  r = await outil("calculer_delais_bail", { quoi: "reponse", reception: "2026-01-15" }); assert.equal(r.structuredContent.limite, "2026-02-15");
  r = await outil("calculer_delais_bail", { quoi: "tribunal", refus: "2026-01-31" }); assert.equal(r.structuredContent.limite, "2026-02-28");
  for (const a of [{}, { quoi: "avis" }, { quoi: "avis", date: "2026-02-30" }, { quoi: "avis", date: "2026-06-30", type_bail: "x" }, { quoi: "avis", date: "2026-06-30", qui: "locataire", type_bail: "court" }, { quoi: "reponse" }, { quoi: "reponse", reception: "demain" }, { quoi: "tribunal", refus: 5 }]) assert.equal((await outil("calculer_delais_bail", a)).isError, true, JSON.stringify(a));
});
await t("taille plafonnée : 413 (annoncée ou en flux), 8 Kio acceptés", async () => {
  const gros = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { x: "a".repeat(9000) } });
  assert.equal((await post(gros)).status, 413);
  const flux = new Request("https://tu.pitonnes.ca/mcp", { method: "POST", body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(gros)); c.close(); } }), duplex: "half" });
  assert.equal((await worker.fetch(flux)).status, 413);
  const ok = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { x: "a".repeat(7000) } });
  assert.equal((await post(ok)).status, 200);
});
await t("débit : 429 + Retry-After quand le binding refuse, clé = IP du client", async () => {
  let cle; const env = { MCP_RL: { limit: async ({ key }) => { cle = key; return { success: false }; } } };
  const r = await post({ jsonrpc: "2.0", id: 1, method: "ping" }, env, { "CF-Connecting-IP": "203.0.113.9" });
  assert.equal(r.status, 429); assert.equal(r.headers.get("retry-after"), "60"); assert.equal(cle, "203.0.113.9");
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { MCP_RL: { limit: async () => ({ success: true }) } })).status, 200);
});
await t("GET et DELETE : 405 ; OPTIONS : 204 avec CORS ; réponses sans cache", async () => {
  for (const m of ["GET", "DELETE", "PUT"]) { const r = await worker.fetch(new Request("https://tu.pitonnes.ca/mcp", { method: m })); assert.equal(r.status, 405); assert.match(r.headers.get("allow"), /POST/); }
  const o = await worker.fetch(new Request("https://tu.pitonnes.ca/mcp", { method: "OPTIONS" })); assert.equal(o.status, 204); assert.equal(o.headers.get("access-control-allow-origin"), "*");
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" })).headers.get("cache-control"), "no-store");
});
await t("ni journal ni stockage : aucun console.*, KV, cache ou fetch sortant dans le code du serveur", () => {
  const code = source(["mcp.js", "mcp-outils.js", "imc-calcul.js"]);
  assert.doesNotMatch(code, /console\.|\bfetch\s*\(|caches\.|\.put\(|KV|waitUntil|Analytics/);
});
await t("les pages ne changent pas : POST ailleurs qu'à /mcp reste 405 GET, HEAD", async () => {
  const r = await worker.fetch(new Request("https://tu.pitonnes.ca/imc", { method: "POST", body: "x" }));
  assert.equal(r.status, 405); assert.equal(r.headers.get("allow"), "GET, HEAD");
});
console.log(`\n${n} contrôles passés`);
