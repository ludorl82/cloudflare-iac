/**
 * Remboursements de TPS et de TVQ sur une habitation neuve pour /remboursement-maison-neuve. Ce sont des règles de
 * loi, qui changent rarement : maj/maj.mjs (voir maj/README.md) relit chaque année les pages officielles et refuse
 * toute mise à jour si leur texte ne dit plus la même chose. Constante globale du Worker : `MAISON`.
 * tps : taux de la TPS ; remboursement pour habitations neuves (RHN) : `taux` de la TPS, `maximum`, plein jusqu'à
 * `pleinJusqua`, nul à `nulA` (juste valeur marchande) ; première habitation : toute la TPS jusqu'à `maximum`,
 * plein jusqu'à `pleinJusqua`, nul à `nulA`. tvq : taux de la TVQ ; remboursement partiel de `tauxRemboursement` de la
 * TVQ jusqu'à `maximum`, plein jusqu'à `pleinJusqua`, nul à `nulA`.
 */
const MAISON = {
  verifie: "2026-11-12",
  tps: {
    taux: 0.05,
    rhn: { taux: 0.36, maximum: 6300, pleinJusqua: 350000, nulA: 450000 },
    premiere: { maximum: 50000, pleinJusqua: 1000000, nulA: 1500000 },
  },
  tvq: { taux: 0.09975, tauxRemboursement: 0.5, maximum: 9975, pleinJusqua: 200000, nulA: 300000 },
  source: [
    ["ARC : remboursement de la TPS/TVH pour les acheteurs d'une première habitation","https://www.canada.ca/fr/agence-revenu/services/impot/entreprises/sujets/tps-tvh-entreprises/remboursements-tps-tvh/remboursement-tps-tvh-acheteurs-premiere-habitations/quel-remboursement.html"],
    ["ARC : remboursement pour habitations neuves","https://www.canada.ca/fr/agence-revenu/services/impot/entreprises/sujets/tps-tvh-entreprises/remboursements-tps-tvh/remboursement-habitations-neuves.html"],
    ["Finances Québec : remboursement accordé aux acheteurs d'habitations résidentielles neuves","https://www.budget.finances.gouv.qc.ca/Budget/outils/depenses-fiscales/fiches/fiche-310303.asp"],
  ],
};
