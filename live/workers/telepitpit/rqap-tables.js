/**
 * Régime québécois d'assurance parentale (RQAP) pour /rqap : cotisations, revenu maximal assurable, semaines et
 * pourcentages des deux régimes. Mis à jour chaque janvier par maj/maj.mjs (voir maj/README.md) ; on peut aussi
 * l'éditer à la main (même format), puis lancer `node live/workers/telepitpit/test-tables-quebec.mjs`.
 * Constante globale du Worker : `RQAP`. Chaque prestation (maternite, paternite, parentalesA, parentalesB, additionnelles,
 * unique) : [nombre de semaines, pourcentage du revenu hebdomadaire moyen].
 */
const RQAP = {
  annee: 2026,
  verifie: "2026-11-12",
  maximum: 103000,
  cotisation: { salarie: 0.0043, employeur: 0.00602, autonome: 0.00764 },
  regimes: {
    base: { nom: "régime de base (longue durée)", maternite: [18,0.7], paternite: [5,0.7], parentalesA: [7,0.7], parentalesB: [25,0.55], additionnelles: [4,0.55], seuilAdditionnel: 8, unique: [5,0.7] },
    particulier: { nom: "régime particulier (courte durée)", maternite: [15,0.75], paternite: [3,0.75], parentalesA: [25,0.75], parentalesB: [0,0.75], additionnelles: [3,0.75], seuilAdditionnel: 6, unique: [3,0.75] },
  },
  source: [
    ["Québec.ca : taux de cotisation au RQAP","https://www.quebec.ca/entreprises-et-travailleurs-autonomes/administrer-gerer/embauche-gestion-personnel/assurance-parentale/taux-cotisations"],
    ["Québec.ca : choix du régime et types de prestations","https://www.quebec.ca/famille-et-soutien-aux-personnes/grossesse-parentalite/aide-financiere-prestations/regime-quebecois-assurance-parentale/grossesse-naissance/choix-regime"],
  ],
};
