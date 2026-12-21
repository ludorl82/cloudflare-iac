// Mise à jour annuelle de tarif-electricite.js (tarif D d'Hydro-Québec, chaque 1er avril).
//
// Deux documents officiels d'Hydro-Québec, indépendants l'un de l'autre, doivent donner les MÊMES trois
// chiffres : la « Grille des tarifs d'électricité » (colonnes avril de l'année précédente et de l'année) et
// le texte des « Tarifs d'électricité en vigueur le 1er avril » (article 2.5, structure du tarif D).
// La hausse doit rester plausible (entre 0 % et 5 % : Hydro-Québec est limitée à 3 % pour les tarifs
// domestiques) ; sinon, refus et alerte.
import { arr, lire, nombreFr, pdfTexte } from "./lib.mjs";

export const urlsElectricite = () => ({
  grille: "https://www.hydroquebec.com/data/documents-donnees/pdf/grille-tarifaire.pdf",
  tarifs: "https://www.hydroquebec.com/data/documents-donnees/pdf/tarifs-electricite.pdf",
});

const normal = (t) => t.replace(/[’‘]/g, "'").replace(/\s+/g, " ").replace(/k W h/g, "kWh").replace(/ | /g, " ");

/** Grille : { annee, avant: {frais, t1, t2}, apres: {frais, t1, t2} } (¢ par jour, ¢ par kWh). */
export function parseGrille(texte) {
  const t = normal(texte);
  const ent = [...t.matchAll(/Prix au 1er avril (\d{4})/g)].map((m) => +m[1]);
  const m = /Tarif D Frais d'accès au réseau, par jour ([\d,]+) ¢ ([\d,]+) ¢ [\d,]+ % Jusqu'à 40 kWh d'énergie par jour, par kWh ([\d,]+) ¢ ([\d,]+) ¢ [\d,]+ % Reste de l'énergie, par kWh ([\d,]+) ¢ ([\d,]+) ¢/.exec(t);
  if (!m || !ent.length) return null;
  const n = (x) => nombreFr(x);
  return { annee: Math.max(...ent), avant: { frais: n(m[1]), t1: n(m[3]), t2: n(m[5]) }, apres: { frais: n(m[2]), t1: n(m[4]), t2: n(m[6]) } };
}

/** Texte des tarifs : { annee, frais, t1, t2 } d'après l'article 2.5 (structure du tarif D). */
export function parseTarifs(texte) {
  const t = normal(texte);
  const an = /en vigueur le 1 ?er avril (\d{4})/.exec(t);
  const m = /structure du tarif D pour un abonnement hebdomadaire est la suivante : ([\d,]+) ¢ de frais d'accès au réseau par jour compris dans la période de consommation plus ([\d,]+) ¢ le kilowattheure pour l'énergie consommée jusqu'à concurrence du produit de 40 kilowattheures par le nombre de jours de la période de consommation et ([\d,]+) ¢ le kilowattheure pour le reste/.exec(t);
  if (!an || !m) return null;
  return { annee: +an[1], frais: nombreFr(m[1]), t1: nombreFr(m[2]), t2: nombreFr(m[3]) };
}

export async function chargerElectricite(lecteur = lire) {
  const u = urlsElectricite(), erreurs = [], essai = async (nom, f) => { try { return await f(); } catch (e) { erreurs.push(`${nom} : ${e.message}`); return null; } };
  return {
    grille: await essai("Hydro-Québec, grille tarifaire", async () => parseGrille(pdfTexte(await lecteur(u.grille, { binaire: true, max: 20_000_000 })))),
    tarifs: await essai("Hydro-Québec, tarifs d'électricité", async () => parseTarifs(pdfTexte(await lecteur(u.tarifs, { binaire: true, max: 20_000_000 })))),
    erreurs,
  };
}

export function candidatElectricite(grille, precedent, annee, jour) {
  return {
    entreEnVigueur: `${annee}-04-01`,
    verifie: jour,
    fraisAccesParJour: grille.apres.frais,
    tranche1: grille.apres.t1,
    tranche2: grille.apres.t2,
    seuilKwhParJour: 40,
    source: precedent.source,
  };
}

export function controlerElectricite({ grille, tarifs, candidat, precedent, annee }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [];
  if (!grille) raisons.push("source officielle illisible : grille tarifaire d'Hydro-Québec (mise en page changée ?)");
  if (!tarifs) raisons.push("source officielle illisible : texte des tarifs d'Hydro-Québec (mise en page changée ?)");
  if (!grille || !tarifs) return { raisons, avertissements, recoupes, nonRecoupes };
  if (grille.annee !== annee) raisons.push(`la grille d'Hydro-Québec est pour avril ${grille.annee}, pas ${annee}`);
  if (tarifs.annee !== annee) raisons.push(`le texte des tarifs d'Hydro-Québec est pour avril ${tarifs.annee}, pas ${annee}`);
  const a = grille.apres;
  if (a.frais === tarifs.frais && a.t1 === tarifs.t1 && a.t2 === tarifs.t2) recoupes.push("tarif D : la grille et le texte des tarifs donnent les mêmes trois chiffres");
  else raisons.push(`écart suspect : la grille (${a.frais} / ${a.t1} / ${a.t2}) ≠ le texte des tarifs (${tarifs.frais} / ${tarifs.t1} / ${tarifs.t2})`);
  const p = precedent;
  // la colonne « avant » de la grille doit être la table actuelle (sinon : on a raté un cycle ou la table a été éditée)
  if (grille.annee === annee && annee === +p.entreEnVigueur.slice(0, 4) + 1) {
    if (grille.avant.t1 === p.tranche1 && grille.avant.t2 === p.tranche2 && grille.avant.frais === p.fraisAccesParJour) recoupes.push("la colonne de l'année précédente de la grille = la table actuelle");
    else raisons.push(`écart suspect : la colonne de l'année précédente de la grille (${grille.avant.frais} / ${grille.avant.t1} / ${grille.avant.t2}) ≠ la table actuelle (${p.fraisAccesParJour} / ${p.tranche1} / ${p.tranche2})`);
  }
  const ecartAnnee = annee - +p.entreEnVigueur.slice(0, 4);
  if (ecartAnnee >= 1) {
    for (const [nom, nv, anc] of [["première tranche", candidat.tranche1, p.tranche1], ["deuxième tranche", candidat.tranche2, p.tranche2], ["frais d'accès", candidat.fraisAccesParJour, p.fraisAccesParJour]]) {
      const r = nv / anc;
      if (r < 1 || r > 1.05) raisons.push(`écart suspect : ${nom} ${anc} → ${nv} (hausse de ${arr((r - 1) * 100, 1)} %, attendu 0 à 5 %)`);
    }
  }
  if (!(candidat.tranche2 > candidat.tranche1 && candidat.tranche1 > 0)) raisons.push("la deuxième tranche doit être plus chère que la première");
  return { raisons, avertissements, recoupes, nonRecoupes };
}

export function ecrireElectricite(T) {
  return `/**
 * Tarif D d'Hydro-Québec (résidentiel) pour /electricite : mis à jour chaque 1er avril par maj/maj.mjs
 * (voir maj/README.md), à partir de deux documents officiels d'Hydro-Québec qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer \`node live/workers/telepitpit/test-tables.mjs\`.
 * Concaténé devant index.js (voir workers-telepitpit.tf) : \`TARIF_D\` est une constante globale du Worker.
 * Prix en cents (¢). Source : Grille des tarifs d'électricité et Tarifs d'électricité en vigueur le 1er avril.
 */
const TARIF_D = {
  entreEnVigueur: ${JSON.stringify(T.entreEnVigueur)},
  verifie: ${JSON.stringify(T.verifie)},
  fraisAccesParJour: ${T.fraisAccesParJour}, // ¢ par jour (non attribués à un appareil)
  tranche1: ${T.tranche1}, // ¢ par kWh, jusqu'à 40 kWh par jour
  tranche2: ${T.tranche2}, // ¢ par kWh, le reste
  seuilKwhParJour: ${T.seuilKwhParJour},
  source: ${JSON.stringify(T.source)},
};
`;
}
