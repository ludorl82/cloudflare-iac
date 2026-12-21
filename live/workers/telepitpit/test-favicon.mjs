// Tests du favicon : `node live/workers/telepitpit/test-favicon.mjs`
// Icônes servies par le Worker (favicon.js), balises sur TOUTES les pages HTML, CSP et cache,
// favicon.js à jour par rapport à icones/ (sinon : python3 live/workers/telepitpit/icones/generer.py).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const d = dirname(fileURLToPath(import.meta.url));
const w = await charger(source());
const get = (p, init) => w.fetch(new Request("https://tu.pitonnes.ca" + p, init));
const oct = async (r) => new Uint8Array(await r.arrayBuffer());
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const dims = (b) => { const v = new DataView(b.buffer, b.byteOffset); return [v.getUint32(16), v.getUint32(20)]; };

// 1. SVG : type, couleurs en dur, thème sombre dans le SVG, rien d'externe
let r = await get("/favicon.svg"), svg = await r.text();
assert.equal(r.status, 200);
assert.match(r.headers.get("content-type"), /^image\/svg\+xml/);
assert.match(svg, /^<svg [^>]*viewBox="0 0 64 64"/);
assert.match(svg, /@media \(prefers-color-scheme:\s*dark\)/);
assert.match(svg, /#c2410c/); assert.match(svg, /#fb923c/);
assert.doesNotMatch(svg, /var\(--|https?:\/\/(?!www\.w3\.org\/2000\/svg)|<script|href=|url\(/);

// 2. favicon.ico : plus de 404 ; conteneur ICO valide portant un PNG 32x32
r = await get("/favicon.ico"); const ico = await oct(r);
assert.equal(r.status, 200); assert.match(r.headers.get("content-type"), /^image\/(x-icon|vnd\.microsoft\.icon)/);
const dv = new DataView(ico.buffer);
assert.deepEqual([dv.getUint16(0, true), dv.getUint16(2, true), dv.getUint16(4, true)], [0, 1, 1]);
assert.deepEqual([ico[6], ico[7]], [32, 32]);
assert.equal(dv.getUint32(14, true), ico.length - 22); assert.equal(dv.getUint32(18, true), 22);
assert.deepEqual([...ico.slice(22, 30)], PNG); assert.deepEqual(dims(ico.slice(22)), [32, 32]);

// 3. apple-touch-icon : PNG 180x180, fond plein (aucun pixel transparent : coins compris)
r = await get("/apple-touch-icon.png"); const at = await oct(r);
assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "image/png");
assert.deepEqual([...at.slice(0, 8)], PNG); assert.deepEqual(dims(at), [180, 180]);
assert.equal(at[25], 6, "RGBA 8 bits"); // l'alpha doit être à 255 partout : voir ci-dessous
{ const { inflateSync } = await import("node:zlib");
  let p = 8, idat = []; while (p < at.length) { const n = new DataView(at.buffer, at.byteOffset + p).getUint32(0); if (String.fromCharCode(...at.slice(p + 4, p + 8)) === "IDAT") idat.push(at.slice(p + 8, p + 8 + n)); p += 12 + n; }
  const brut = inflateSync(Buffer.concat(idat)); // filtre 0 partout (generer.py)
  for (let y = 0; y < 180; y++) { assert.equal(brut[y * 721], 0); for (let x = 0; x < 180; x++) assert.equal(brut[y * 721 + 1 + x * 4 + 3], 255, `pixel transparent en ${x},${y}`); } }

// 4. En-têtes : cache raisonnable (un jour), nosniff, HEAD sans corps, mauvaise méthode refusée
for (const p of ["/favicon.svg", "/favicon.ico", "/apple-touch-icon.png"]) {
  const x = await get(p), h = await get(p, { method: "HEAD" });
  assert.equal(x.headers.get("cache-control"), "public, max-age=86400", p);
  assert.equal(x.headers.get("x-content-type-options"), "nosniff", p);
  assert.equal(h.status, 200, p); assert.equal((await h.arrayBuffer()).byteLength, 0, p);
  assert.equal((await get(p, { method: "POST", body: "x" })).status, 405, p);
}
assert.equal((await get("/favicon.ico/")).status, 200, "barre finale tolérée comme les pages");

// 5. Balises sur TOUTES les pages HTML : accueil, catégories, outils, versions sans JS (adresse avec requête),
//    /suggerer, /lien-court, pige. Exploration par les liens depuis la vitrine + chemins du sitemap.
const LIENS = ['<link rel="icon" href="/favicon.ico" sizes="32x32">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">', '<link rel="apple-touch-icon" href="/apple-touch-icon.png">'];
const vues = new Set(["/"]), file = ["/", ...[...(await (await get("/sitemap.xml")).text()).matchAll(/<loc>https:\/\/tu\.pitonnes\.ca([^<]*)<\/loc>/g)].map((m) => m[1] || "/")], pages = [];
while (file.length) {
  const p = file.shift(); if (pages.includes(p)) continue;
  const r = await get(p), h = await r.text(); if (!(r.headers.get("content-type") || "").includes("text/html")) continue;
  pages.push(p);
  for (const l of LIENS) assert.ok(h.includes(l), `${p} : balise absente : ${l}`);
  assert.equal(h.split("<head>").length, 2); assert.ok(h.indexOf("favicon.ico") < h.indexOf("</head>"), `${p} : balises hors du <head>`);
  assert.match(r.headers.get("content-security-policy"), /img-src 'self'/, `${p} : la CSP doit permettre l'icône (Firefox applique img-src aux favicons)`);
  assert.doesNotMatch(r.headers.get("content-security-policy"), /img-src[^;]*(https?:|\*|data:)/, p);
  for (const m of h.matchAll(/href="(\/[^"#?]*)"/g)) { const q = m[1].replace(/\/+$/, "") || "/"; if (!pages.includes(q) && !/\.(ico|svg|png)$/.test(q)) file.push(q); }
}
assert.ok(pages.length >= 20, "exploration : " + pages.length + " pages seulement");
for (const p of ["/", "/imc", "/suggerer", "/lien-court", "/pige-de-noel"]) assert.ok(pages.includes(p), p + " pas explorée");
// versions sans JavaScript : l'adresse avec paramètres (résultat du serveur, 200 ou 422) porte aussi les balises
for (const p of ["/imc?systeme=metrique&taille=170&poids=70", "/imc?taille=zzz&poids=70"]) {
  const r = await get(p), h = await r.text(); assert.ok([200, 422].includes(r.status), p);
  for (const l of LIENS) assert.ok(h.includes(l), `${p} : balise absente`);
}
// pages d'erreur : texte brut (pas de <head>), donc pas de balise ; une requête /favicon.ico ne donne plus 404
assert.equal((await get("/nexiste-pas")).status, 404);
assert.doesNotMatch(await (await get("/nexiste-pas")).text(), /<head/);

// 6. Aucune ressource externe ajoutée ; favicon.js à jour avec icones/
const js = readFileSync(join(d, "favicon.js"), "utf8");
assert.doesNotMatch(js.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, ""), /https?:\/\//);
assert.ok(js.includes(readFileSync(join(d, "icones/favicon.svg"), "utf8").trim()), "favicon.js périmé : relancer icones/generer.py");
for (const [nom, c] of [["favicon-32.png", "FAVICON_PNG32_B64"], ["apple-touch-icon.png", "APPLE_TOUCH_B64"]])
  assert.ok(js.includes(`${c} = "${readFileSync(join(d, "icones", nom)).toString("base64")}"`), `favicon.js périmé : ${nom}`);
console.log(`favicon : OK (${pages.length} pages HTML vérifiées)`);
