/**
 * Pourcentages du Tribunal administratif du logement (TAL) pour /loyer : mis à jour chaque janvier par
 * maj/maj.mjs (voir maj/README.md), à partir de deux publications officielles qui doivent concorder ; on peut
 * aussi l'éditer à la main (même format), puis lancer `node live/workers/telepitpit/test-tables-quebec.mjs`.
 * Constante globale du Worker : `TAL`. Méthode en vigueur pour les avis de modification de bail donnés à
 * compter du 1er janvier 2026. `periodes` : le bail renouvelé commence dans [debut, fin] ; `base` : pourcentage de
 * base (IPC du Québec, moyenne sur trois ans) ; `services` : pourcentage pour la partie du loyer qui paie des
 * services rattachés à la personne même du locataire ; `immobilisation` : pourcentage des dépenses d'immobilisation.
 */
const TAL = {
  annee: 2026,
  verifie: "2026-11-12",
  periodes: [
    { annee: 2026, debut: "2026-04-02", fin: "2027-04-01", base: 0.031, services: 0.067, immobilisation: 0.05 },
    { annee: 2025, debut: "2025-04-02", fin: "2026-04-01", base: 0.045, services: 0.06, immobilisation: 0.05 },
  ],
  source: [
    ["TAL : pourcentages applicables aux critères de fixation de loyer","https://www.tal.gouv.qc.ca/fr/reconduction-du-bail-et-fixation-de-loyer/pourcentages-applicables-aux-criteres-de-fixation-de-loyer"],
  ],
};
