/**
 * Frais de garde pour /frais-de-garde : crédit d'impôt remboursable du Québec pour frais de garde d'enfants
 * (taux selon le revenu familial, plafonds de frais) et contribution réduite des services de garde
 * subventionnés (CPE). Mis à jour chaque janvier par maj/maj.mjs (voir maj/README.md) ; on peut aussi
 * l'éditer à la main (même format), puis lancer `node live/workers/telepitpit/test-tables.mjs`.
 * Constante globale du Worker : `GARDE`.
 *
 * paliers : [revenu familial maximal du palier, taux du crédit] ; au-delà du dernier, `tauxMin`.
 * Revenu Québec, qui publie le barème, refuse les robots : les paliers viennent du guide des mesures
 * fiscales de la Chaire en fiscalité et en finances publiques de l'Université de Sherbrooke, recoupé
 * avec l'indexation de Retraite Québec (voir maj/garde.mjs).
 */
const GARDE = {
  annee: 2026,
  verifie: "2026-11-12",
  paliers: [[25305, 0.78], [44620, 0.75], [46270, 0.74], [47935, 0.73], [49565, 0.72], [51225, 0.71], [122290, 0.7]],
  tauxMin: 0.67,
  plafonds: { moins7: 12525, autre: 6305, handicap: 17145 },
  ageMax: 14, // enfant admissible : moins de 14 ans à un moment de l'année (16 ans avant 2026)
  cpe: { tarifJour: 9.65 }, // $ par jour, contribution réduite, indexée chaque 1er janvier
  source: [
    ["CFFP (Université de Sherbrooke) : crédit d'impôt pour frais de garde d'enfants","https://cffp.recherche.usherbrooke.ca/outils-ressources/guide-mesures-fiscales/credit-impot-frais-garde-enfants/"],
    ["Revenu Québec : barème des taux du crédit d'impôt pour frais de garde d'enfants","https://www.revenuquebec.ca/fr/citoyens/credits-dimpot/credit-dimpot-pour-frais-de-garde-denfants/versements-anticipes/bareme-des-taux-du-credit-dimpot-pour-frais-de-garde-denfants-2026/"],
    ["Québec.ca : tarifs des services de garde","https://www.quebec.ca/famille-et-soutien-aux-personnes/enfance/garderies-et-services-de-garde/tarifs"],
  ],
};
