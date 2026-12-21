// Assemble le Worker comme Terraform (concaténation, dans le même ordre que workers-telepitpit.tf).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const d = dirname(fileURLToPath(import.meta.url));
export const FILES = ["impots-tables.js", "tarif-electricite.js", "bienvenue-tables.js", "celi-tables.js", "garde-tables.js", "tal-tables.js", "rqap-tables.js", "ae-tables.js", "enfants-tables.js", "maison-neuve-tables.js", "vacances-tables.js", "emprunt-tables.js", "bail-tables.js", "imc-calcul.js", "calculs.js", "favicon.js", "index.js", "pige.js", "outils.js", "lien-court.js", "bob-suggestions.js", "serveur.js", "pages-lastmod.js", "pages.js", "mcp-outils.js", "mcp.js"];
export const source = (files = FILES) => files.map((f) => readFileSync(join(d, f), "utf8")).join("\n");
