/**
 * Assurance-emploi (prestations régulières) pour /assurance-emploi : taux de prestation, maximum de la
 * rémunération annuelle assurable et prestation hebdomadaire maximale. Mis à jour chaque janvier par
 * maj/maj.mjs (voir maj/README.md) ; on peut aussi l'éditer à la main (même format), puis lancer
 * `node live/workers/telepitpit/test-tables-quebec.mjs`. Constante globale du Worker : `AE`.
 * `maximumHebdo` : la prestation maximale que publie Service Canada (le maximum assurable × le taux ÷ 52, arrondi).
 */
const AE = {
  annee: 2026,
  verifie: "2026-11-12",
  taux: 0.55,
  maximumAssurable: 68900,
  maximumHebdo: 729,
  source: [
    ["Service Canada : montant des prestations d'assurance-emploi","https://www.canada.ca/fr/services/prestations/ae/assurance-emploi-reguliere/montant-prestation.html"],
  ],
};
