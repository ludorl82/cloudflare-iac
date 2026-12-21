/**
 * Plafonds du CELI (compte d'épargne libre d'impôt) et règles du CELIAPP pour /celi : mis à jour chaque
 * janvier par maj/maj.mjs (voir maj/README.md), à partir de pages officielles de l'Agence du revenu du
 * Canada qui doivent concorder ; on peut aussi l'éditer à la main (même format), puis lancer
 * `node live/workers/telepitpit/test-tables.mjs`. Constante globale du Worker : `CELI`.
 */
const CELI = {
  annee: 2026,
  verifie: "2026-11-12",
  plafonds: { 2009: 5000, 2010: 5000, 2011: 5000, 2012: 5000, 2013: 5500, 2014: 5500, 2015: 10000, 2016: 5500, 2017: 5500, 2018: 5500, 2019: 6000, 2020: 6000, 2021: 6000, 2022: 6000, 2023: 6500, 2024: 7000, 2025: 7000, 2026: 7000 },
  celiapp: { annuel: 8000, report: 8000, vie: 40000, depuis: 2023 },
  source: [
    ["ARC : cotiser à un CELI, plafond de cotisation","https://www.canada.ca/fr/agence-revenu/services/impot/particuliers/sujets/compte-epargne-libre-impot/cotiser/avant.html"],
    ["ARC : cotiser à un CELIAPP","https://www.canada.ca/fr/agence-revenu/services/impot/particuliers/sujets/compte-epargne-libre-impot-achat-premiere-propriete/cotiser-un-celiapp.html"],
  ],
};
