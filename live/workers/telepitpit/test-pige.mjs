// Tests de /pige-de-noel : `node live/workers/telepitpit/test-pige.mjs`
// Assemble les fichiers du Worker comme Terraform (assemble.mjs), charge la page par fetch(), en extrait
// le <script> et exerce l'objet K (aucun DOM).
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { webcrypto } from "node:crypto";
import { source } from "./assemble.mjs";

const d = dirname(fileURLToPath(import.meta.url));
const src = source();
const tmp = mkdtempSync(join(tmpdir(), "pige-"));
writeFileSync(join(tmp, "w.mjs"), src);
const worker = (await import(pathToFileURL(join(tmp, "w.mjs")).href)).default;
const res = await worker.fetch(new Request("https://tu.pitonnes.ca/pige-de-noel"));
assert.equal(res.status, 200);
assert.match(res.headers.get("content-security-policy"), /connect-src 'none'/);
const html = await res.text();
assert.match(html, /<title>[^<]{10,}<\/title>/);
assert.match(html, /<meta name="description" content="[^"]{40,}">/);
assert.match(html, /rel="canonical" href="https:\/\/tu\.pitonnes\.ca\/pige-de-noel"/);
assert.doesNotMatch(html, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(|<script[^>]+src=|<img|<iframe|googletagmanager|analytics/i);
const home = await (await worker.fetch(new Request("https://tu.pitonnes.ca/"))).text();
assert.ok(home.includes('href="/pige-de-noel"'), "vitrine");
const sm = await (await worker.fetch(new Request("https://tu.pitonnes.ca/sitemap.xml"))).text();
assert.ok(sm.includes("<loc>https://tu.pitonnes.ca/pige-de-noel</loc>"), "sitemap");
assert.ok(sm.includes("<loc>https://tu.pitonnes.ca/imc</loc>") && sm.includes("<loc>https://tu.pitonnes.ca/</loc>"), "sitemap existant conservé");
console.log("ok  page : statut, CSP, title, description, canonical, pas de réseau, vitrine, sitemap");

new Function(html.match(/<script>([\s\S]*)<\/script>/)[1])();
const K = globalThis.K;
const rnd = (n) => K.randInt(n, (a) => webcrypto.getRandomValues(a));
let n = 1;
const t = (name, f) => { f(); n++; console.log("ok  " + name); };

t("noms : lignes vides ignorées, doublons (sans égard à la casse) signalés", () => {
  const r = K.parseNames("Alice\n\n  bruno \nALICE\nChloé\r\nDavid"); assert.deepEqual(r.noms, ["Alice", "bruno", "Chloé", "David"]); assert.deepEqual(r.doublons, ["ALICE"]);
});
t("exclusions : groupes mutuels, noms inconnus signalés", () => {
  const noms = ["Alice", "Bruno", "Chloé", "David"], x = K.parseExcl("alice, Bruno\nChloé / David / Alice\nZoé + Bruno", noms);
  assert.ok(x.interdit[0][1] && x.interdit[1][0] && x.interdit[2][3] && x.interdit[3][2] && x.interdit[0][2] && x.interdit[2][0]); assert.ok(!x.interdit[1][2]); assert.deepEqual(x.inconnus, ["Zoé"]);
});
const forb = (nn, groups) => { const noms = Array.from({ length: nn }, (_, i) => "P" + i); return K.parseExcl(groups, noms).interdit; };
t("1 000 tirages de 6 personnes avec deux couples : personne ne se pige, exclusions et échanges directs respectés", () => {
  const f = forb(6, "P0, P1\nP2, P3");
  for (let i = 0; i < 1000; i++) { const r = K.draw(6, f, true, rnd); assert.ok(r && r.reciproqueEvitee); const p = r.tirage; assert.equal(new Set(p).size, 6);
    for (let g = 0; g < 6; g++) { assert.notEqual(p[g], g); assert.ok(!f[g][p[g]]); assert.notEqual(p[p[g]], g); } }
});
t("sans exclusion : tous les tirages sont des dérangements (2 à 12 personnes)", () => {
  for (let m = 2; m <= 12; m++) for (let i = 0; i < 100; i++) { const r = K.draw(m, forb(m, ""), false, rnd); assert.ok(r); assert.equal(new Set(r.tirage).size, m); r.tirage.forEach((v, g) => assert.notEqual(v, g)); }
});
t("deux personnes : possible sans exclusion (échange direct forcé, option abandonnée), impossible avec exclusion", () => {
  const r = K.draw(2, forb(2, ""), true, rnd); assert.deepEqual(r.tirage, [1, 0]); assert.equal(r.reciproqueEvitee, false);
  assert.equal(K.draw(2, forb(2, "P0, P1"), false, rnd), null);
});
t("impossibilités : trois personnes toutes exclues, un groupe qui n'a qu'un seul receveur possible pour deux", () => {
  assert.equal(K.possible(3, forb(3, "P0, P1, P2")), false);
  assert.equal(K.possible(4, forb(4, "P0, P1, P2")), false); // P0, P1, P2 ne peuvent piger que P3 : 3 donneurs pour 1 receveur
  assert.equal(K.possible(4, forb(4, "P0, P1\nP2, P3")), true);
  assert.equal(K.draw(4, forb(4, "P0, P1, P2"), false, rnd), null);
});
t("cas serré (4 pers., 2 couples) : respecte les exclusions même si l'échange direct est inévitable", () => {
  const f = forb(4, "P0, P1\nP2, P3");
  for (let i = 0; i < 300; i++) { const r = K.draw(4, f, true, rnd); r.tirage.forEach((v, g) => { assert.ok(v !== g && !f[g][v]); }); }
});
t("trois personnes : les deux dérangements sortent à parts à peu près égales", () => {
  const c = {}; for (let i = 0; i < 20000; i++) { const k = K.draw(3, forb(3, ""), true, rnd).tirage.join(); c[k] = (c[k] || 0) + 1; }
  assert.deepEqual(Object.keys(c).sort(), ["1,2,0", "2,0,1"]); Object.values(c).forEach((v) => assert.ok(v > 9000 && v < 11000, JSON.stringify(c)));
});
t("aléa : khi-deux de randInt sur 10 valeurs", () => { const c = Array(10).fill(0); for (let i = 0; i < 100000; i++) c[rnd(10)]++; assert.ok(c.reduce((s, x) => s + (x - 10000) ** 2 / 10000, 0) < 27.9); });
t("lien : aller-retour (accents, apostrophes, émoji), fragment sans caractère à échapper, jamais de « ? » ni « & »", () => {
  const url = K.lien("https://tu.pitonnes.ca/pige-de-noel", "Chloé", "Zoë 🎄 O'Brien", "25 $", "Noël chez grand-maman");
  assert.match(url, /^https:\/\/tu\.pitonnes\.ca\/pige-de-noel#r=[A-Za-z0-9_-]+$/);
  assert.deepEqual(K.lire("#r=" + url.split("#r=")[1]), { d: "Chloé", a: "Zoë 🎄 O'Brien", b: "25 $", e: "Noël chez grand-maman" });
});
t("lien : fragment invalide ou autre -> null", () => { assert.equal(K.lire(""), null); assert.equal(K.lire("#x=1"), null); assert.equal(K.lire("#r=%%%"), null); assert.equal(K.lire("#r=" + K.b64('{"d":1}')), null); });
console.log(`\n${n} contrôles passés`);
