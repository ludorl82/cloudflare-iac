/**
 * Règles du prêt hypothécaire pour /capacite-emprunt : test de résistance fédéral (taux de qualification), ratios d'endettement
 * de la SCHL, mise de fonds minimale et primes de l'assurance prêt hypothécaire. Ce sont des règles fédérales qui changent
 * rarement : maj/maj.mjs (voir maj/README.md) relit chaque année les pages officielles et REFUSE toute mise à jour si leur texte
 * ne dit plus la même chose que la table. Constante globale du Worker : `EMPRUNT`.
 * resistance : taux de qualification = le plus élevé de (taux du contrat + majoration) et plancher (fractions). ratios : ABD
 * (amortissement brut de la dette) et ATD (amortissement total de la dette) maximaux, en fractions du revenu brut. miseDeFonds :
 * 5 % de la tranche jusqu'à `tranche`, `taux2` au-delà, 20 % à partir de `plafondAssurable` (prix de la propriété). primes :
 * [LTV maximal, prime sur le prêt] pour une assurance obligatoire (mise de fonds de moins de 20 %).
 */
const EMPRUNT = {
  verifie: "2026-11-13",
  resistance: { majoration: 0.02, plancher: 0.0525 },
  ratios: { abd: 0.39, atd: 0.44 },
  miseDeFonds: { taux1: 0.05, tranche: 500000, taux2: 0.1, plafondAssurable: 1500000, sansAssurance: 0.2 },
  primes: [[0.85, 0.028], [0.9, 0.031], [0.95, 0.04]],
  source: [
    ["BSIF : taux minimal de qualification","https://osfi-bsif.gc.ca/Eng/fi-if/in-ai/Pages/mqr-nfo.aspx"],
    ["SCHL : critères de l'assurance prêt hypothécaire (ABD 39 %, ATD 44 %)","https://www.cmhc-schl.gc.ca/consumers/home-buying/mortgage-loan-insurance-for-consumers/what-are-the-general-requirements-to-qualify-for-homeowner-mortgage-loan-insurance"],
    ["SCHL : primes de l'assurance prêt hypothécaire","https://www.cmhc-schl.gc.ca/en/finance-and-investing/mortgage-loan-insurance/mortgage-loan-insurance-homeownership-programs/cmhc-mortgage-loan-insurance-cost"],
    ["ACFC : mise de fonds minimale","https://www.canada.ca/en/financial-consumer-agency/services/mortgages/down-payment.html"],
  ],
};
