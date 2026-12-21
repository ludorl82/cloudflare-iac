/**
 * Vacances annuelles et jours fériés du Québec pour /vacances-feries : ce sont des règles de loi (Loi sur les normes du
 * travail), qui changent rarement. maj/maj.mjs (voir maj/README.md) relit chaque année les pages de la CNESST et REFUSE
 * toute mise à jour si leur texte ne dit plus la même chose que la table. Constante globale du Worker : `VACANCES`.
 * paliers : durée de service continu à la fin de l'année de référence [deAns, aAns[, semaines de vacances (au plus pour moins
 * d'un an : 1 jour par mois complet), taux de l'indemnité sur le salaire brut. ferie : indemnité d'un jour férié = `fraction`
 * du salaire gagné pendant les `semaines` semaines complètes de paie précédant la semaine du congé.
 * feries : regle = fixe (mois, jour) ; paques (Vendredi saint ou lundi de Pâques, au choix de l'employeur) ; lundi-avant
 * (lundi qui précède le mois/jour) ; lundi-rang (Nième lundi du mois) ; fixe-ou-lendemain (jour fixe, ou le lendemain si dimanche).
 */
const VACANCES = {
  verifie: "2026-11-13",
  reference: { debut: "1er mai", fin: "30 avril" },
  paliers: [
    { nom: "moins d'un an de service continu", deAns: 0, aAns: 1, semaines: 2, parMois: 1, taux: 0.04 },
    { nom: "de 1 an à moins de 3 ans de service continu", deAns: 1, aAns: 3, semaines: 2, taux: 0.04 },
    { nom: "3 ans de service continu ou plus", deAns: 3, aAns: null, semaines: 3, taux: 0.06 },
  ],
  ferie: { fraction: 0.05, semaines: 4 },
  feries: [
    { id: "an", nom: "Jour de l'An", regle: "fixe", mois: 1, jour: 1 },
    { id: "paques", nom: "Vendredi saint ou lundi de Pâques (au choix de l'employeur)", regle: "paques" },
    { id: "patriotes", nom: "Journée nationale des patriotes", regle: "lundi-avant", mois: 5, jour: 25 },
    { id: "fete-nationale", nom: "Fête nationale du Québec", regle: "fixe", mois: 6, jour: 24 },
    { id: "fete-canada", nom: "Fête du Canada", regle: "fixe-ou-lendemain", mois: 7, jour: 1 },
    { id: "travail", nom: "Fête du Travail", regle: "lundi-rang", mois: 9, rang: 1 },
    { id: "action-de-grace", nom: "Action de grâce", regle: "lundi-rang", mois: 10, rang: 2 },
    { id: "noel", nom: "Noël", regle: "fixe", mois: 12, jour: 25 },
  ],
  source: [
    ["CNESST : vacances annuelles","https://cnesst.gouv.qc.ca/fr/conditions-travail/conges/vacances-annuelles"],
    ["CNESST : jours fériés","https://www.cnesst.gouv.qc.ca/fr/conditions-travail/conges/jours-feries"],
  ],
};
