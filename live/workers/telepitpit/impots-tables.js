/**
 * Tables de /impots, /salaire-net et /reer (tu.pitonnes.ca) : TOUT ce qu'il faut changer chaque année.
 * Fichier GÉNÉRÉ par maj/maj.mjs (mise à jour annuelle, voir maj/README.md) à partir du jeu de données ouvert
 * MashxLabz/canada-tax-data, recoupé avec les documents officiels ; on peut aussi l'éditer à la main
 * (même format), puis lancer `node live/workers/telepitpit/test-tables.mjs`.
 *
 * Concaténé devant les autres fichiers au déploiement (live/workers-telepitpit.tf) : `IMPOTS` est une
 * constante globale du Worker. Barème : [[seuil inférieur du palier, taux], ...], seuil 0 en premier.
 * Les taux sont des fractions (0.14 = 14 %).
 */
const IMPOTS = {
  annee: 2026,
  verifie: "2026-11-12",
  sources: [["ARC : taux et paliers 2026 (page du 25 juin 2026)", "https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html"], ["ARC : T4127, formules de retenues (édition de juillet 2026), tableau 8.2 : montants personnels, surtaxe de l'Ontario, abattement du Québec", "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jul/t4127-jul-payroll-deductions-formulas.html"], ["ARC : taux et maximums de l'AE 2026 (Québec compris)", "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/employment-insurance-ei/ei-premium-rates-maximums.html"], ["ARC : cotisations au RPC 2026 (maximum de 4 230,45 $)", "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums.html"], ["Revenu Québec : taux d'imposition 2026, Principaux changements 2026 (employeur)", "https://www.revenuquebec.ca/fr/citoyens/declaration-de-revenus/produire-votre-declaration-de-revenus/taux-dimposition/"], ["RAMQ (infolettre 236, 8 janvier 2026) : RRQ, RQAP et AE du Québec 2026", "https://www.ramq.gouv.qc.ca/fr/professionnels/actualites/2026-01-08/modifications-aux-contributions-annee-2026"]],
  federal: {
    brackets: [[0, 0.14], [58523, 0.205], [117045, 0.26], [181440, 0.29], [258482, 0.33]],
    bpaMax: 16452,
    bpaMin: 14829,
    bpaFrom: 181440,
    bpaTo: 258482,
    creditRate: 0.14,
  },
  abattementQuebec: 0.165,
  provinces: {
    QC: {
      nom: "Québec",
      bpa: 18952,
      creditRate: 0.14,
      brackets: [[0, 0.14], [54345, 0.19], [108680, 0.24], [132245, 0.2575]],
    },
    ON: {
      nom: "Ontario",
      bpa: 12989,
      creditRate: 0.0505,
      brackets: [[0, 0.0505], [53891, 0.0915], [107785, 0.1116], [150000, 0.1216], [220000, 0.1316]],
      surtaxe: [[5818, 0.2], [7446, 0.36]],
    },
    AB: {
      nom: "Alberta",
      bpa: 22769,
      creditRate: 0.08,
      brackets: [[0, 0.08], [61200, 0.1], [154259, 0.12], [185111, 0.13], [246813, 0.14], [370220, 0.15]],
    },
    BC: {
      nom: "Colombie-Britannique",
      bpa: 13216,
      creditRate: 0.056,
      brackets: [[0, 0.056], [50363, 0.077], [100728, 0.105], [115648, 0.1229], [140430, 0.147], [190405, 0.168], [265545, 0.205]],
    },
    MB: {
      nom: "Manitoba",
      bpa: 15780,
      creditRate: 0.108,
      brackets: [[0, 0.108], [47000, 0.1275], [100000, 0.174]],
      bpaReduit: [200000, 400000],
      avertissement: "Manitoba : paliers de 47 000 $ et 100 000 $ (T4032-MB de janvier 2026 et jeu de données ouvert) ; la page des paliers de l'ARC affiche 47 564 $ et 101 200 $ : écart non résolu entre sources officielles.",
    },
    NB: {
      nom: "Nouveau-Brunswick",
      bpa: 13664,
      creditRate: 0.094,
      brackets: [[0, 0.094], [52333, 0.14], [104666, 0.16], [193861, 0.195]],
    },
    NL: {
      nom: "Terre-Neuve-et-Labrador",
      bpa: 13094,
      creditRate: 0.087,
      brackets: [[0, 0.087], [44678, 0.145], [89354, 0.158], [159528, 0.178], [223340, 0.198], [285319, 0.208], [570638, 0.213], [1141275, 0.218]],
      avertissement: "Terre-Neuve-et-Labrador : montant personnel de l'année complète, 13 094 $ (11 188 $ de janvier à juin, 15 000 $ de juillet à décembre, selon le T4032 et le T4127).",
    },
    NS: {
      nom: "Nouvelle-Écosse",
      bpa: 11932,
      creditRate: 0.0879,
      brackets: [[0, 0.0879], [30995, 0.1495], [61991, 0.1667], [97417, 0.175], [157124, 0.21]],
    },
    PE: {
      nom: "Île-du-Prince-Édouard",
      bpa: 15000,
      creditRate: 0.095,
      brackets: [[0, 0.095], [33928, 0.1347], [65820, 0.166], [106890, 0.1762], [142520, 0.19], [200000, 0.2]],
    },
    SK: {
      nom: "Saskatchewan",
      bpa: 20381,
      creditRate: 0.105,
      brackets: [[0, 0.105], [54532, 0.125], [155805, 0.145]],
    },
    NT: {
      nom: "Territoires du Nord-Ouest",
      bpa: 18198,
      creditRate: 0.059,
      brackets: [[0, 0.059], [53003, 0.086], [106009, 0.122], [172346, 0.1405]],
    },
    NU: {
      nom: "Nunavut",
      bpa: 19659,
      creditRate: 0.04,
      brackets: [[0, 0.04], [55801, 0.07], [111602, 0.09], [181439, 0.115]],
    },
    YT: {
      nom: "Yukon",
      bpa: "federal",
      creditRate: 0.064,
      brackets: [[0, 0.064], [58523, 0.09], [117045, 0.109], [181440, 0.128], [500000, 0.15]],
    },
  },
  cotisations: {
    rpc: {
      taux: 0.0595,
      exemption: 3500,
      max1: 74600,
      taux2: 0.04,
      max2: 85000,
    },
    rrq: {
      taux: 0.063,
      exemption: 3500,
      max1: 74600,
      taux2: 0.04,
      max2: 85000,
    },
    ae: {
      taux: 0.0163,
      max: 68900,
    },
    aeQc: {
      taux: 0.013,
      max: 68900,
    },
    rqap: {
      taux: 0.0043,
      max: 103000,
    },
  },
};
