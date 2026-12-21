// Tests des catégories de la vitrine : `node live/workers/telepitpit/test-categories.mjs`
// Échoue si une page n'a pas de catégorie, si une catégorie est inconnue ou vide, si une page de
// catégorie manque au sitemap, ou si un outil MCP n'a pas de catégorie.
import assert from "node:assert/strict";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };
const get = (w, p, init) => w.fetch(new Request("https://tu.pitonnes.ca" + p, init));

/** Les problèmes de catégories d'un source assemblé (liste vide si tout va bien). */
export async function auditerCategories(src) {
  const pb = [];
  const w = await charger(src + "\nglobalThis.__d = { PAGES, CATEGORIES, catPath, MCP_OUTILS, MCP_PAGES };");
  const { PAGES, CATEGORIES, catPath, MCP_OUTILS, MCP_PAGES } = globalThis.__d;
  const ids = new Set(CATEGORIES.map((c) => c.id));
  if (ids.size !== CATEGORIES.length) pb.push("catégories : id en double");
  for (const p of PAGES) {
    if (!p.categorie) pb.push(`page sans catégorie : ${p.path}`);
    else if (!ids.has(p.categorie)) pb.push(`catégorie inconnue « ${p.categorie} » : ${p.path}`);
  }
  const sm = await (await get(w, "/sitemap.xml")).text();
  const home = await (await get(w, "/")).text();
  for (const c of CATEGORIES) {
    if (!PAGES.some((p) => p.categorie === c.id)) pb.push(`catégorie vide : ${c.id}`);
    if (PAGES.some((p) => p.path === catPath(c))) pb.push(`chemin de catégorie déjà pris par un outil : ${catPath(c)}`);
    if (!sm.includes(`<loc>https://tu.pitonnes.ca${catPath(c)}</loc>`)) pb.push(`page de catégorie absente du sitemap : ${catPath(c)}`);
    const r = await get(w, catPath(c));
    if (r.status !== 200) pb.push(`page de catégorie ${catPath(c)} : ${r.status}`);
    else {
      const h = await r.text();
      if (!h.includes(`<link rel="canonical" href="https://tu.pitonnes.ca${catPath(c)}">`)) pb.push(`canonical manquant : ${catPath(c)}`);
      if (/noindex/.test(h) || /noindex/.test(r.headers.get("x-robots-tag") || "")) pb.push(`catégorie non indexable : ${catPath(c)}`);
      for (const p of PAGES.filter((p) => p.categorie === c.id)) if (!h.includes(`href="${p.path}"`)) pb.push(`${catPath(c)} ne liste pas ${p.path}`);
    }
    if (!home.includes(`href="${catPath(c)}"`)) pb.push(`vitrine sans lien vers ${catPath(c)}`);
  }
  for (const o of MCP_OUTILS) if (!MCP_PAGES[o.nom]) pb.push(`outil MCP sans page (donc sans catégorie) : ${o.nom}`);
  return pb;
}

await t("le site tel quel : toutes les pages ont une catégorie connue, chaque catégorie a sa page", async () => {
  assert.deepEqual(await auditerCategories(source()), []);
});
await t("l'audit ÉCHOUE si une page n'a pas de catégorie", async () => {
  const mut = source().replace('{ path: "/imc", categorie: "divers",', '{ path: "/imc",');
  assert.notEqual(mut, source());
  assert.ok((await auditerCategories(mut)).some((x) => x.includes("page sans catégorie : /imc")));
});
await t("l'audit ÉCHOUE si une page nomme une catégorie inconnue", async () => {
  const mut = source().replace('{ path: "/imc", categorie: "divers",', '{ path: "/imc", categorie: "inconnue",');
  assert.ok((await auditerCategories(mut)).some((x) => x.includes("catégorie inconnue")));
});
await t("l'audit ÉCHOUE si une catégorie devient vide", async () => {
  const mut = source().replace(/categorie: "divers"/g, 'categorie: "auto"');
  assert.ok((await auditerCategories(mut)).some((x) => x.includes("catégorie vide : divers")));
});
await t("l'audit ÉCHOUE si une page de catégorie manque au sitemap", async () => {
  const mut = source().replace("...CATEGORIES.map(catPath), ", "");
  assert.ok((await auditerCategories(mut)).some((x) => x.includes("absente du sitemap")));
});
await t("vitrine : 10 sections, 43 outils, recherche cachée sans JavaScript, notes honnêtes gardées", async () => {
  const w = await charger(source());
  const h = await (await get(w, "/")).text();
  assert.equal((h.match(/<section data-cat=/g) || []).length, 10);
  assert.equal((h.match(/<a class="card"/g) || []).length, 43);
  assert.match(h, /<input id="q"[^>]* hidden>/); // visible seulement si le script s'exécute
  assert.ok(!/<section[^>]* hidden/.test(h));    // sans script, toutes les sections sont visibles
  assert.ok(h.includes("Exceptions : le <a href=\"/lien-court\">raccourcisseur de liens</a>"));
  assert.ok(h.includes('<a href="/suggerer">chat de suggestions</a> envoie ce que vous écrivez à Bob'));
  // la tuile est la toute dernière de la grille, et rien du chat ne se charge sur l'accueil
  const tuiles = [...h.matchAll(/<a class="card" href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(tuiles.at(-1), "/suggerer");
  assert.ok(!/turnstile|api\/suggerer/i.test(h));
  assert.ok(!/<script src|https?:\/\/[^"' ]+\.js/.test(h)); // aucun script externe : la CSP reste intacte
});
await t("outils : NOTE_LOCAL toujours sur les pages d'outils", async () => {
  const w = await charger(source());
  const h = await (await get(w, "/taxes")).text();
  assert.ok(h.includes("Avec JavaScript, le calcul se fait sur votre appareil"));
});
await t("vitrine : le filtre de recherche, exécuté dans un DOM simulé", async () => {
  const w = await charger(source());
  const h = await (await get(w, "/")).text();
  const script = h.match(/<script>([\s\S]*)<\/script>/)[1];
  const mk = (data, hidden = true) => ({ data, hidden, getAttribute(k) { return this.data[k]; } });
  const cartes = [mk({ "data-q": "Impôt sur le revenu Fédéral" }, false), mk({ "data-q": "REER Économie d'impôt" }, false), mk({ "data-q": "Pourboire Avant ou après taxes" }, false)];
  const sec = (cat, cs) => ({ hidden: false, getAttribute: () => cat, querySelectorAll: () => cs });
  const secs = [sec("Impôts et paie", cartes.slice(0, 2)), sec("Achats au quotidien", cartes.slice(2))];
  const q = { hidden: true, value: "", ecouteurs: {}, addEventListener(e, f) { this.ecouteurs[e] = f; } };
  const vide = { hidden: true }, lab = { hidden: true };
  const document = { getElementById: (i) => ({ q, vide, "q-label": lab })[i], querySelectorAll: () => secs };
  new Function("document", script)(document);
  assert.equal(q.hidden, false); // le script révèle le champ
  const saisir = (v) => { q.value = v; q.ecouteurs.input(); };
  saisir("IMPOT"); // sans accent, sans casse
  assert.deepEqual(cartes.map((c) => c.hidden), [false, false, true]);
  assert.equal(secs[1].hidden, true); assert.equal(secs[0].hidden, false);
  saisir("zzz"); assert.equal(vide.hidden, false);
  saisir(""); assert.deepEqual(cartes.map((c) => c.hidden), [false, false, false]); assert.equal(secs[1].hidden, false);
});
await t("MCP : la catégorie est dans la description, les noms ne changent pas", async () => {
  const w = await charger(source());
  const r = await (await get(w, "/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).json();
  const par = Object.fromEntries(r.result.tools.map((o) => [o.name, o.description]));
  assert.equal(Object.keys(par).length, 20);
  assert.ok(par.calculer_imc.startsWith("[Catégorie : Divers] Calcule l'indice"));
  assert.ok(par.calculer_rqap.startsWith("[Catégorie : Famille et prestations] "));
  assert.ok(par.calculer_augmentation_loyer.startsWith("[Catégorie : Maison et logement] "));
});
console.log(`\n${n} contrôles passés`);
