/**
 * Délais d'un bail de logement au Québec pour /delais-bail : avis de modification (hausse de loyer) du locateur, réponse du
 * locataire, demande du locateur au Tribunal administratif du logement (TAL). Ce sont des règles du Code civil du Québec
 * (art. 1942, 1945 et 1947), reprises dans l'avis TAL-819 du Tribunal : maj/maj.mjs (voir maj/README.md) relit chaque année les
 * documents du TAL et REFUSE toute mise à jour si leur texte ne dit plus la même chose que la table. Constante globale du Worker :
 * `BAIL`. avis : de minMois à maxMois mois (de minJours à maxJours jours pour la chambre) avant la fin du bail (avant la date de la
 * modification pour un bail à durée indéterminée). locataireTypes : les baux pour lesquels l'avis du locataire qui quitte est
 * couvert (Éducaloi). Dates seulement : aucun conseil juridique.
 */
const BAIL = {
  verifie: "2026-11-13",
  avis: {
    long: { nom: "bail de 12 mois ou plus", minMois: 3, maxMois: 6 },
    court: { nom: "bail de moins de 12 mois", minMois: 1, maxMois: 2 },
    indetermine: { nom: "bail à durée indéterminée", minMois: 1, maxMois: 2 },
    chambre: { nom: "bail d'une chambre", minJours: 10, maxJours: 20 },
  },
  locataireTypes: ["long", "indetermine"],
  reponseMois: 1,
  tribunalMois: 1,
  source: [
    ["TAL : avis d'augmentation de loyer (TAL-819) et tableau des délais","https://www.tal.gouv.qc.ca/sites/default/files/notices/TAL_819_E.pdf"],
    ["TAL : questions et réponses sur l'augmentation de loyer","https://www.tal.gouv.qc.ca/sites/default/files/Laugmentation%20de%20loyer.pdf"],
    ["Éducaloi : le renouvellement de bail et la hausse de loyer","https://educaloi.qc.ca/capsules/le-renouvellement-de-bail-et-la-hausse-de-loyer"],
  ],
};
