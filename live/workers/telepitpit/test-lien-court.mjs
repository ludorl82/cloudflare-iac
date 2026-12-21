// Tests de /lien-court : `node live/workers/telepitpit/test-lien-court.mjs`
// La seule page dont la CSP ouvre une connexion (vers lyn.cx) et un script externe (Turnstile).
import assert from "node:assert/strict";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const w = await charger(source());
const get = (p) => w.fetch(new Request("https://tu.pitonnes.ca" + p));
let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

const r = await get("/lien-court");
const html = await r.text();
const csp = r.headers.get("content-security-policy");

await t("page : statut, title, description, canonical, vitrine, sitemap", async () => {
  assert.equal(r.status, 200);
  assert.match(html, /<title>[^<]{10,}<\/title>/);
  assert.match(html, /<meta name="description" content="[^"]{40,}">/);
  assert.match(html, /rel="canonical" href="https:\/\/tu\.pitonnes\.ca\/lien-court"/);
  assert.ok((await (await get("/")).text()).includes('href="/lien-court"'));
  assert.ok((await (await get("/sitemap.xml")).text()).includes("<loc>https://tu.pitonnes.ca/lien-court</loc>"));
});
await t("CSP : lyn.cx et Turnstile seulement, rien d'autre d'ouvert", () => {
  assert.match(csp, /^default-src 'none'/);
  assert.match(csp, /connect-src https:\/\/lyn\.cx;/);
  assert.match(csp, /form-action https:\/\/lyn\.cx;/);
  assert.match(csp, /script-src 'unsafe-inline' https:\/\/challenges\.cloudflare\.com;/);
  assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com;/);
  assert.doesNotMatch(csp, /\*|http:|'unsafe-eval'/);
});
await t("les AUTRES pages gardent connect-src 'none' et form-action 'none'", async () => {
  for (const p of ["/", "/imc", "/code-qr", "/pige-de-noel"]) {
    const c = (await get(p)).headers.get("content-security-policy");
    assert.match(c, /connect-src 'none'/, p);
    assert.match(c, /form-action 'none'/, p);
  }
});
await t("formulaire : vrai POST vers lyn.cx (repli sans JS), Turnstile, aucun autre réseau", () => {
  assert.match(html, /<form[^>]+method="post"[^>]+action="https:\/\/lyn\.cx\/creer"/);
  assert.match(html, /class="cf-turnstile"/);
  assert.match(html, /<noscript>/);
  assert.deepEqual([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]), ["https://challenges.cloudflare.com/turnstile/v0/api.js"]);
  assert.doesNotMatch(html, /<img|<iframe|googletagmanager|analytics|sendBeacon|XMLHttpRequest|WebSocket/i);
  const appels = [...html.matchAll(/fetch\(([^,)]+)/g)].map((m) => m[1]);
  assert.deepEqual(appels, ["API"]);
  assert.match(html, /var API="https:\/\/lyn\.cx\/api\/creer"/);
});
await t("le script en ligne s'évalue et le code QR du lien court se calcule", () => {
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  delete globalThis.K;
  new Function(m[1])();
  const q = globalThis.K.qr("https://lyn.cx/bcdfgh", "M");
  assert.ok(q && q.size >= 21);
});
console.log(`\n${n} contrôles passés`);
