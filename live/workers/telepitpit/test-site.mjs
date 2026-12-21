// Tests du site : `node live/workers/telepitpit/test-site.mjs`
// Échoue si une page servie par le Worker manque au sitemap, si une page du sitemap n'est pas
// servie ou pas liée depuis la vitrine, ou si la date de dernière modification (lastmod) est
// périmée : voir pages.js et lastmod.mjs.
import assert from "node:assert/strict";
import { source } from "./assemble.mjs";
import { charger, sha } from "./lastmod.mjs";

const get = (w, p) => w.fetch(new Request("https://tu.pitonnes.ca" + p));

/** Rend la liste des problèmes (vide si tout va bien). */
export async function auditer(src) {
  const w = await charger(src), pb = [];
  const sm = await (await get(w, "/sitemap.xml")).text();
  const urls = [...sm.matchAll(/<loc>https:\/\/tu\.pitonnes\.ca([^<]*)<\/loc>(<lastmod>([^<]*)<\/lastmod>)?/g)].map((m) => ({ path: m[1], lastmod: m[3] }));
  const dansSitemap = new Set(urls.map((u) => u.path));
  if (dansSitemap.size !== urls.length) pb.push("sitemap : URL en double");

  // 1. Pages atteignables par les liens (exploration depuis la vitrine)
  const vues = new Map(), file = ["/"];
  while (file.length) {
    const p = file.shift(); if (vues.has(p)) continue;
    const r = await get(w, p); const h = await r.text(); vues.set(p, { status: r.status, html: h, type: r.headers.get("content-type") || "" });
    if (r.status === 200) for (const m of h.matchAll(/href="(\/[^"#?]*)"/g)) file.push(m[1].replace(/\/+$/, "") || "/");
  }
  // 2. Chemins écrits dans le code (routes ajoutées à la main, hors liste)
  const candidats = new Set();
  for (const m of src.matchAll(/["'`](\/[a-z0-9][a-z0-9-]*)["'`]/g)) candidats.add(m[1]);
  for (const p of candidats) if (!vues.has(p)) { const r = await get(w, p); vues.set(p, { status: r.status, html: await r.text(), type: r.headers.get("content-type") || "" }); }

  for (const [p, v] of vues) if (v.status === 200 && v.type.includes("text/html") && !dansSitemap.has(p)) pb.push(`page servie absente du sitemap : ${p}`);
  const vitrine = vues.get("/").html;
  for (const u of urls) {
    const v = vues.get(u.path) || (await (async () => { const r = await get(w, u.path); return { status: r.status, html: await r.text() }; })());
    if (v.status !== 200) pb.push(`sitemap : ${u.path} ne répond pas 200`);
    if (u.path !== "/" && !vitrine.includes(`href="${u.path}"`)) pb.push(`sitemap : ${u.path} n'est pas lié depuis la vitrine`);
    if (!u.lastmod || !/^\d{4}-\d{2}-\d{2}$/.test(u.lastmod)) pb.push(`sitemap : ${u.path} sans lastmod valide`);
    else if (u.lastmod > new Date().toISOString().slice(0, 10)) pb.push(`sitemap : lastmod dans le futur pour ${u.path}`);
    // fraîcheur : la date doit correspondre au contenu servi (voir lastmod.mjs)
    const m = src.match(new RegExp(`${JSON.stringify(u.path).replace(/[/]/g, "\\/")}: \\{ date: "([^"]*)", sha: "([^"]*)" \\}`));
    if (!m) pb.push(`lastmod absent de pages-lastmod.js pour ${u.path} : lancez node live/workers/telepitpit/lastmod.mjs`);
    else if (m[2] !== sha(v.html)) pb.push(`page modifiée sans date à jour : ${u.path} : lancez node live/workers/telepitpit/lastmod.mjs`);
  }
  const robots = await (await get(w, "/robots.txt")).text();
  if (!robots.includes("Sitemap: https://tu.pitonnes.ca/sitemap.xml")) pb.push("robots.txt sans la ligne Sitemap");
  return pb;
}

let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

await t("le site tel quel : aucune page servie hors du sitemap, dates à jour, vitrine complète", async () => {
  const pb = await auditer(source()); assert.deepEqual(pb, []);
});
await t("l'audit ÉCHOUE si une route servie manque à la liste (route cachée ajoutée au Worker)", async () => {
  const mut = source().replace('const path = pathname.replace(/\\/+$/, "") || "/";', 'const path = pathname.replace(/\\/+$/, "") || "/";\n    if (path === "/cachee") return new Response("<!doctype html><title>cachée</title>", { headers: HEADERS });');
  assert.notEqual(mut, source());
  assert.ok((await auditer(mut)).some((x) => x.includes("/cachee")));
});
await t("l'audit ÉCHOUE si une page de la liste est retirée du sitemap", async () => {
  const mut = source().replace("...PAGES.map((p) => p.path)]", "...PAGES.map((p) => p.path).slice(1)]");
  assert.notEqual(mut, source());
  const pb = await auditer(mut); assert.ok(pb.some((x) => x.includes("absente du sitemap")), pb.join("|"));
});
await t("l'audit ÉCHOUE si une page change sans que sa date soit mise à jour", async () => {
  const mut = source().replace("Tirage au sort de cadeaux", "Tirage au sort de cadeaux (modifié)").replace("<title>Pige de Noël : tirage", "<title>Pige de Noël modifiée : tirage");
  const pb = await auditer(mut); assert.ok(pb.some((x) => x.includes("modifiée sans date")), pb.join("|"));
});
await t("l'audit ÉCHOUE si une page de la liste n'est plus liée depuis la vitrine", async () => {
  const mut = source().replace('<a class="${cls}" href="${p.path}"', '<a class="${cls}" data-x="${p.path}"');
  assert.ok((await auditer(mut)).some((x) => x.includes("lié depuis la vitrine")));
});
console.log(`\n${n} contrôles passés`);
