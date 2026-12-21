/**
 * Droits de mutation immobilière (« taxe de bienvenue ») pour /taxe-de-bienvenue : mis à jour chaque
 * année par maj/maj.mjs (voir maj/README.md), à partir de pages officielles qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer `node live/workers/telepitpit/test-tables.mjs`.
 * Concaténé devant calculs.js (voir workers-telepitpit.tf) : `BIENVENUE` est une constante globale du Worker.
 *
 * annees[AAAA] = l'exercice financier municipal (l'année civile). `seuils` : les deux montants qui
 * séparent les tranches de base à 0,5 % / 1 % / 1,5 %, indexés chaque 1er janvier (ministère des
 * Affaires municipales). `montreal` : la grille de la Ville de Montréal, publiée par la Ville
 * (une année de Montréal peut manquer tant qu'elle n'est pas publiée). `credit` : crédit d'impôt
 * remboursable pour l'accès à la propriété (première habitation), rétroactif au 1er janvier 2026.
 */
const BIENVENUE = {
  exercice: 2026,
  verifie: "2026-11-12",
  annees: {
    2026: {
      seuils: [62900, 315000],
      montreal: [[62900, 0.005], [315000, 0.01], [552300, 0.015], [1104700, 0.02], [2136500, 0.025], [3113000, 0.035], [null, 0.04]],
    },
    2027: {
      seuils: [64400, 322600],
      indexation: 0.024173,
    },
  },
  credit: { exoneration: 5000, taux: 0.25, plafondTranche: 3500, maximum: 5875, depuis: "2026-01-01" },
  source: [
    ["Québec.ca : droits sur les mutations immobilières","https://www.quebec.ca/gouvernement/gestion-municipale/finances-fiscalite-municipales/fiscalite/droits-mutations-immobilieres"],
    ["Ville de Montréal : comment sont calculés les droits sur les mutations immobilières","https://montreal.ca/articles/comment-sont-calcules-les-droits-sur-les-mutations-immobilieres-9279"],
  ],
};
