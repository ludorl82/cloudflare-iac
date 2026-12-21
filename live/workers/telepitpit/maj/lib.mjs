// Outils communs de la mise à jour annuelle des tables (voir README.md).
// Aucune dépendance : Node 22 seulement (+ python3 avec pypdf et cryptography pour les PDF).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// On se présente honnêtement : un programme, son but, son site. Jamais de faux navigateur :
// un site qui refuse les robots (Revenu Québec) est lu autrement ou signalé, pas contourné.
export const UA = "telepitpit-maj/1.0 (+https://tu.pitonnes.ca; mise a jour annuelle des tables)";
const ici = dirname(fileURLToPath(import.meta.url));

export async function lire(url, { binaire = false, delai = 30000, max = 8_000_000 } = {}) {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, signal: AbortSignal.timeout(delai), redirect: "follow" });
  if (!r.ok) throw new Error(`${url} : HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > max) throw new Error(`${url} : trop gros (${buf.length} octets)`);
  if (!binaire && /^\s*<!doctype html[\s\S]{0,4000}Message d'erreur/i.test(buf.subarray(0, 4500).toString("utf8"))) throw new Error(`${url} : page d'erreur ou barrière anti-robot`);
  return binaire ? buf : buf.toString("utf8");
}

export function pdfTexte(buf) {
  const d = mkdtempSync(join(tmpdir(), "maj-pdf-"));
  const f = join(d, "doc.pdf");
  writeFileSync(f, buf);
  return execFileSync("python3", ["-I", join(ici, "pdftexte.py"), f], { encoding: "utf8", maxBuffer: 64_000_000 });
}

const ENTITES = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#34;": '"', "&ndash;": "–", "&rsquo;": "’", "&#160;": " " };
export function htmlTexte(h) {
  return h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITES[e.toLowerCase()] ?? " ")
    .replace(/[  ‑]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// « 1,141,275.01 » → 1141275.01 ; « $53,891 » → 53891 ; « 5.05% » → 5.05
export const nombre = (s) => Number(String(s).replace(/[$%\s  ,]/g, ""));
// Format français : « 7,065 ¢ » → 7.065 ; « 54 345 » → 54345
export const nombreFr = (s) => Number(String(s).replace(/[\s  ]/g, "").replace(",", "."));
// Arrondi à n décimales sans bruit de virgule flottante
export const arr = (x, n = 6) => Math.round(x * 10 ** n) / 10 ** n;
export const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Les sources d'une table, une paire [titre, adresse] par ligne, pour le fichier de données.
export const fmtSources = (source) => `[\n${source.map((s) => `    ${JSON.stringify(s)},`).join("\n")}\n  ]`;
