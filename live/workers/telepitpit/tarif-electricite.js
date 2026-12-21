/**
 * Tarif D d'Hydro-Québec (résidentiel) pour /electricite : mis à jour chaque 1er avril par maj/maj.mjs
 * (voir maj/README.md), à partir de deux documents officiels d'Hydro-Québec qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer `node live/workers/telepitpit/test-tables.mjs`.
 * Concaténé devant index.js (voir workers-telepitpit.tf) : `TARIF_D` est une constante globale du Worker.
 * Prix en cents (¢). Source : Grille des tarifs d'électricité et Tarifs d'électricité en vigueur le 1er avril.
 */
const TARIF_D = {
  entreEnVigueur: "2026-04-01",
  verifie: "2026-11-12",
  fraisAccesParJour: 46.154, // ¢ par jour (non attribués à un appareil)
  tranche1: 7.065, // ¢ par kWh, jusqu'à 40 kWh par jour
  tranche2: 11.142, // ¢ par kWh, le reste
  seuilKwhParJour: 40,
  source: ["Hydro-Québec : Grille des tarifs d'électricité 2026","https://www.hydroquebec.com/data/documents-donnees/pdf/grille-tarifaire.pdf"],
};
