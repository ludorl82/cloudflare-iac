// Met à jour pages-lastmod.js : `node live/workers/telepitpit/lastmod.mjs` (à lancer après avoir
// modifié une page ou la liste ; la date du jour est mise sur les pages dont l'empreinte a changé).
// `--check` ne modifie rien et sort en erreur si une date est périmée (utilisé par test-site.mjs).
import { writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { source } from "./assemble.mjs";

export async function charger(src) {
  const f = join(mkdtempSync(join(tmpdir(), "telepitpit-")), "worker.mjs");
  writeFileSync(f, src);
  return (await import(pathToFileURL(f).href)).default;
}
export const sha = (s) => createHash("sha256").update(s).digest("hex");
export async function empreintes(worker) {
  const get = async (p) => (await worker.fetch(new Request("https://tu.pitonnes.ca" + p))).text();
  const sm = await get("/sitemap.xml");
  const out = {};
  for (const m of sm.matchAll(/<loc>https:\/\/tu\.pitonnes\.ca([^<]*)<\/loc>/g)) out[m[1]] = sha(await get(m[1]));
  return out;
}
const fichier = join(dirname(fileURLToPath(import.meta.url)), "pages-lastmod.js");

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const worker = await charger(source());
  const actuel = await empreintes(worker);
  // on évalue le fichier existant (une simple constante) pour relire les dates.
  const txt = readFileSync(fichier, "utf8");
  const ancien = new Function(txt + "; return LASTMOD;")();
  const jour = process.env.LASTMOD_DATE || new Date().toISOString().slice(0, 10);
  const neuf = {};
  const perimees = [];
  for (const [p, h] of Object.entries(actuel)) {
    if (ancien[p] && ancien[p].sha === h) neuf[p] = ancien[p];
    else { neuf[p] = { date: jour, sha: h }; perimees.push(p); }
  }
  if (process.argv.includes("--check")) {
    if (perimees.length) { console.error("Dates périmées ou absentes : " + perimees.join(", ") + "\nLancez : node live/workers/telepitpit/lastmod.mjs"); process.exit(1); }
    console.log("lastmod à jour"); process.exit(0);
  }
  const corps = Object.entries(neuf).map(([p, v]) => `  ${JSON.stringify(p)}: { date: ${JSON.stringify(v.date)}, sha: ${JSON.stringify(v.sha)} },`).join("\n");
  writeFileSync(fichier, `/**
 * GÉNÉRÉ par \`node live/workers/telepitpit/lastmod.mjs\` : ne pas éditer à la main.
 * Pour chaque page servie : la date de sa dernière modification et l'empreinte (SHA-256) de
 * l'HTML servi à cette date. Voir pages.js.
 */
const LASTMOD = {
${corps}
};
`);
  console.log(perimees.length ? "Mis à jour : " + perimees.join(", ") : "Rien à changer");
}
