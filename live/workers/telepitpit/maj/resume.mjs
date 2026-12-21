#!/usr/bin/env node
// Résumé d'une exécution de la mise à jour : lit rapport/*.json et écrit, dans le dossier donné,
//   resume.md  (page « résumé » du job)      ntfy.txt (message d'alerte)      ntfy-titre.txt, ntfy-priorite.txt, etat.txt
// usage : node maj/resume.mjs DOSSIER [--tests=ok|echec|non] [--commit=SHA] [--apply=ok|echec|non]
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dossier = process.argv[2];
const arg = (n, def) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? def;
const tests = arg("tests", "non"), commit = arg("commit", ""), apply = arg("apply", "non");
const rapports = readdirSync(dossier).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(dossier, f), "utf8")));

const rang = { inchange: 0, maj: 1, refuse: 2, erreur: 3 };
let etat = rapports.reduce((e, r) => (rang[r.resultat] > rang[e] ? r.resultat : e), "inchange");
if (etat === "maj" && (tests === "echec" || apply === "echec")) etat = "refuse";
const nom = { impots: "Tables d'impôt", electricite: "Tarif D d'Hydro-Québec", bienvenue: "Taxe de bienvenue", celi: "CELI et CELIAPP", garde: "Frais de garde", tal: "Pourcentages du TAL", rqap: "RQAP", ae: "Assurance-emploi", enfants: "Allocations pour enfants", maison: "Remboursements maison neuve", vacances: "Vacances et jours fériés", emprunt: "Règles du prêt hypothécaire", bail: "Délais d'un bail" };

let md = `# Mise à jour des tables de tu.pitonnes.ca : ${etat.toUpperCase()}\n\n`;
for (const r of rapports) {
  md += `## ${nom[r.table]} ${r.annee} : ${r.resultat}\n\n`;
  if (r.raisons.length) md += `**Raisons du refus ou de l'erreur :**\n${r.raisons.map((x) => `- ${x}`).join("\n")}\n\n`;
  if (r.erreurs?.length) md += `**Sources illisibles :**\n${r.erreurs.map((x) => `- ${x}`).join("\n")}\n\n`;
  if (r.diff.length) md += `**Changements :**\n${r.diff.slice(0, 80).map((x) => `- ${x}`).join("\n")}${r.diff.length > 80 ? `\n- … et ${r.diff.length - 80} autres` : ""}\n\n`;
  if (r.avertissements.length) md += `**Avertissements :**\n${r.avertissements.map((x) => `- ${x}`).join("\n")}\n\n`;
  md += `<details><summary>${r.recoupes.length} chiffres recoupés avec une source officielle</summary>\n\n${r.recoupes.map((x) => `- ${x}`).join("\n")}\n\n</details>\n\n`;
  if (r.nonRecoupes.length) md += `<details><summary>Non recoupés (une seule source lisible)</summary>\n\n${r.nonRecoupes.map((x) => `- ${x}`).join("\n")}\n\n</details>\n\n`;
}
md += `Tests : ${tests}. Commit : ${commit || "aucun"}. Déploiement (apply) : ${apply}.\n`;

const lignes = (r) => `${nom[r.table]} ${r.annee} : ${r.resultat}`;
let titre, corps;
if (etat === "refuse" || etat === "erreur") {
  titre = "Tables telepitpit : mise à jour REFUSÉE" + (etat === "erreur" ? " (source illisible)" : "");
  corps = rapports.filter((r) => r.resultat === "refuse" || r.resultat === "erreur").map((r) => `${lignes(r)}\n${r.raisons.slice(0, 4).map((x) => "- " + x).join("\n")}${r.erreurs?.length ? "\n" + r.erreurs.slice(0, 3).map((x) => "- " + x).join("\n") : ""}`).join("\n\n");
  if (tests === "echec") corps += "\nLes tests ont échoué après l'écriture : rien n'a été publié.";
  if (apply === "echec") corps += "\nLe déploiement (apply) a échoué : voir le job.";
  corps += "\nRien n'a été changé en ligne. Détails : résumé du job (Actions > maj-tables).";
} else if (etat === "maj") {
  titre = "Tables telepitpit : mises à jour et déployées";
  corps = rapports.filter((r) => r.resultat === "maj").map((r) => `${lignes(r)} (${r.diff.length} changements, ${r.recoupes.length} chiffres recoupés)`).join("\n") + (commit ? `\nCommit ${commit.slice(0, 9)}.` : "") + "\nÉcarts acceptés ou chiffres non recoupés : voir le résumé du job.";
} else {
  titre = "Tables telepitpit : rien à changer";
  corps = rapports.map(lignes).join("\n");
}
writeFileSync(join(dossier, "resume.md"), md);
writeFileSync(join(dossier, "ntfy-titre.txt"), titre);
writeFileSync(join(dossier, "ntfy.txt"), corps + "\n");
writeFileSync(join(dossier, "ntfy-priorite.txt"), etat === "refuse" || etat === "erreur" ? "high" : etat === "maj" ? "default" : "min");
writeFileSync(join(dossier, "etat.txt"), etat + "\n");
console.log(etat);
void existsSync;
