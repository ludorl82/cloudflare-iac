/**
 * Allocations pour enfants pour /allocations-enfants : Allocation canadienne pour enfants (ACE, ARC) et
 * Allocation famille (Retraite Québec). Mises à jour par maj/maj.mjs (voir maj/README.md) quand une nouvelle
 * période de versement commence (en juillet) ; on peut aussi les éditer à la main (même format), puis lancer
 * `node live/workers/telepitpit/test-tables-quebec.mjs`. Constante globale du Worker : `ENFANTS`.
 * `periode` : de juillet à juin, selon le revenu de l'année `anneeBase`.
 * ACE : `seuils` = [début de la réduction, début de la seconde réduction] ; `taux1[k]` = taux de la première réduction pour
 * k+1 enfant(s) (4 = quatre ou plus) ; `fixe2[k]` + `taux2[k]` = réduction totale au-delà du second seuil.
 * Allocation famille : réduction de `taux` au-delà du seuil (couple ou famille monoparentale) sur le total des enfants,
 * sans descendre sous le minimum.
 */
const ENFANTS = {
  periode: "juillet 2026 à juin 2027",
  anneeBase: 2025,
  verifie: "2026-11-12",
  ace: { moins6: 8157, de6a17: 6883, seuils: [38237, 82847], taux1: [0.07, 0.135, 0.19, 0.23], fixe2: [3123, 6022, 8476, 10260], taux2: [0.032, 0.057, 0.08, 0.095] },
  af: { maximum: 3068, minimum: 1221, monoMaximum: 1077, monoMinimum: 430, seuilCouple: 60398, seuilMono: 44032, taux: 0.04, scolaire: 127, handicapMensuel: 241 },
  source: [
    ["ARC : Allocation canadienne pour enfants, combien vous pourriez recevoir","https://www.canada.ca/fr/agence-revenu/services/prestations-enfants-familles/allocation-canadienne-enfants/combien-recevoir.html"],
    ["Retraite Québec : montants des prestations et données de base","https://www.retraitequebec.gouv.qc.ca/fr/montants-prestations-et-donnees-base"],
  ],
};
