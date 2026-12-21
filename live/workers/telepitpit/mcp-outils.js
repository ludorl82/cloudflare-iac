/**
 * Les outils du serveur MCP de tu.pitonnes.ca (tu.pitonnes.ca/mcp) : la liste de ce que
 * l'on peut appeler. Le protocole est dans mcp.js ; ici, seulement les outils.
 *
 * Un outil = une entrée de MCP_OUTILS :
 *   nom          identifiant (minuscules, tirets bas)
 *   description  EN FRANÇAIS, écrite pour un modèle : quand l'utiliser, ce qu'il rend, les unités
 *   schema       JSON Schema des arguments (type "object")
 *   executer     (arguments) => { texte, donnees }, ou lève MCP_ERREUR_OUTIL("message")
 * Il appelle un module de calcul PUR (comme imcModule, imc-calcul.js), celui-là même que la
 * page de l'outil insère dans son <script> : un seul calcul, deux façons de le servir.
 *
 * Fichier concaténé APRÈS les modules de calcul et AVANT mcp.js : voir workers-telepitpit.tf.
 */
const MCP_ERREUR_OUTIL = (message) => Object.assign(new Error(message), { outil: true });

const IMC_AVERTISSEMENT =
  "Ce résultat est une information générale, pas un avis médical : l'IMC ne distingue pas le muscle du gras, " +
  "ne tient pas compte de l'âge, du sexe ni de l'origine, et ne s'applique pas aux enfants ni aux femmes enceintes. " +
  "Pour interpréter ce chiffre, il faut consulter un professionnel de la santé.";

const nombre = (args, cle, obligatoire) => {
  const v = args[cle];
  if (v === undefined || v === null) {
    if (obligatoire) throw MCP_ERREUR_OUTIL(`Il manque « ${cle} ».`);
    return 0;
  }
  if (typeof v !== "number" || !Number.isFinite(v)) throw MCP_ERREUR_OUTIL(`« ${cle} » doit être un nombre.`);
  return v;
};

const entier = (args, cle, obligatoire, min, max) => {
  const v = nombre(args, cle, obligatoire);
  if (args[cle] === undefined || args[cle] === null) return undefined;
  if (!Number.isInteger(v)) throw MCP_ERREUR_OUTIL(`« ${cle} » doit être un nombre entier.`);
  if (v < min || v > max) throw MCP_ERREUR_OUTIL(`« ${cle} » doit être entre ${min} et ${max}.`);
  return v;
};
const borne = (args, cle, obligatoire, min, max, defaut) => {
  if ((args[cle] === undefined || args[cle] === null) && !obligatoire) return defaut;
  const v = nombre(args, cle, obligatoire);
  if (v < min || v > max) throw MCP_ERREUR_OUTIL(`« ${cle} » doit être entre ${min} et ${max}.`);
  return v;
};
const choix = (args, cle, valeurs, defaut) => {
  const v = args[cle] === undefined || args[cle] === null ? defaut : args[cle];
  if (!valeurs.includes(v)) throw MCP_ERREUR_OUTIL(`« ${cle} » doit valoir : ${valeurs.join(", ")}.`);
  return v;
};
const dateArg = (args, cle, obligatoire) => {
  const v = args[cle];
  if (v === undefined || v === null || v === "") { if (obligatoire) throw MCP_ERREUR_OUTIL(`Il manque « ${cle} » (AAAA-MM-JJ).`); return undefined; }
  const d = datesModule().parse(String(v));
  if (!d || d.getUTCFullYear() < 1900 || d.getUTCFullYear() > 2200) throw MCP_ERREUR_OUTIL(`« ${cle} » doit être une date AAAA-MM-JJ entre 1900 et 2200.`);
  return String(v);
};
const booleen = (args, cle, defaut) => {
  const v = args[cle];
  if (v === undefined || v === null) return defaut;
  if (typeof v !== "boolean") throw MCP_ERREUR_OUTIL(`« ${cle} » doit être vrai ou faux.`);
  return v;
};

const MCP_OUTILS = [
  {
    nom: "calculer_imc",
    description:
      "Calcule l'indice de masse corporelle (IMC) d'un adulte à partir du poids et de la taille, " +
      "et rend l'IMC (une décimale), sa catégorie selon la classification de l'Organisation mondiale de la Santé " +
      "reprise par Santé Canada (insuffisance pondérale, poids normal, embonpoint, obésité classe I, II ou III) " +
      "et un avertissement : ce n'est pas un avis médical. " +
      "Deux systèmes d'unités : « metrique » (poids en kilogrammes, taille en centimètres) ou " +
      "« imperial » (poids en livres, taille en pieds et pouces). " +
      "Utiliser seulement quand la personne donne son poids et sa taille ; ne jamais en deviner. " +
      "Valable pour les adultes de 18 ans et plus : le dire si la personne est mineure ou enceinte. " +
      "Les valeurs hors limites (taille entre 0,5 et 2,6 m, poids entre 2 et 500 kg) sont refusées.",
    schema: {
      type: "object",
      properties: {
        systeme: { type: "string", enum: ["metrique", "imperial"], description: "« metrique » : kg et cm. « imperial » : lb, pieds et pouces." },
        poids: { type: "number", description: "Poids : en kilogrammes si systeme = metrique, en livres si imperial." },
        taille_cm: { type: "number", description: "Taille en centimètres (systeme = metrique seulement), par exemple 170." },
        pieds: { type: "number", description: "Pieds de la taille (systeme = imperial seulement), par exemple 5 pour 5 pi 7 po." },
        pouces: { type: "number", description: "Pouces de la taille en plus des pieds (systeme = imperial seulement), par exemple 7. 0 si absent." },
      },
      required: ["systeme", "poids"],
      additionalProperties: false,
    },
    executer(args) {
      const systeme = args.systeme;
      if (systeme !== "metrique" && systeme !== "imperial") throw MCP_ERREUR_OUTIL("« systeme » doit valoir « metrique » ou « imperial ».");
      const entree =
        systeme === "imperial"
          ? { systeme, poids: nombre(args, "poids", true), pieds: nombre(args, "pieds", false), pouces: nombre(args, "pouces", false) }
          : { systeme, poids: nombre(args, "poids", true), taille: nombre(args, "taille_cm", true) };
      if (systeme === "imperial" && args.pieds == null && args.pouces == null) throw MCP_ERREUR_OUTIL("Il manque la taille : « pieds » et « pouces ».");
      const r = imcModule().calculer(entree);
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      const imc = Number(r.imc.toFixed(1));
      return {
        texte: `IMC ${String(imc).replace(".", ",")} : ${r.categorie} (${r.plage}). ${IMC_AVERTISSEMENT}`,
        donnees: { imc, categorie: r.categorie, plage: r.plage, avertissement: IMC_AVERTISSEMENT },
      };
    },
  },
  // ----- Lot 1 -----
  {
    nom: "calculer_taxe_de_bienvenue",
    description:
      "Calcule les droits de mutation immobilière (« taxe de bienvenue ») au Québec à partir du prix d'achat : détail par tranche, base d'imposition, taux moyen. " +
      "« ville » = « autre » pour les tranches de base de la province, indexées chaque 1er janvier (0,5 %, 1 %, 1,5 %), ou « montreal » pour la grille de la Ville de Montréal. " +
      "Rend aussi, si « premiere » est vrai, une estimation du crédit d'impôt remboursable pour l'accès à la propriété (première habitation). " +
      "La base d'imposition est la plus élevée du prix et de la valeur marchande (valeur au rôle × facteur comparatif) si elle est donnée. Estimation : certaines municipalités ont un taux plus élevé au-delà de 500 000 $. " +
      "Utiliser seulement quand la personne donne un prix ; ne jamais en deviner.",
    schema: {
      type: "object",
      properties: {
        prix: { type: "number", description: "Prix d'achat en dollars canadiens." },
        valeur: { type: "number", description: "Valeur marchande de l'immeuble en dollars (facultatif)." },
        ville: { type: "string", enum: ["autre", "montreal"], description: "« montreal » pour Montréal, « autre » pour les tranches de base (par défaut)." },
        annee: { type: "integer", description: "Exercice (année du transfert) : 2026 ou 2027 (par défaut l'exercice en cours de la table). La grille de Montréal n'existe que pour les années publiées." },
        premiere: { type: "boolean", description: "Première habitation : estimer le crédit d'impôt remboursable." },
      },
      required: ["prix"],
      additionalProperties: false,
    },
    executer(args) {
      const prix = borne(args, "prix", true, 0, 1e10), valeur = borne(args, "valeur", false, 0, 1e10, 0), ville = choix(args, "ville", ["autre", "montreal"], "autre");
      const annee = args.annee === undefined || args.annee === null ? BIENVENUE.exercice : entier(args, "annee", true, 1900, 2200), premiere = booleen(args, "premiere", false);
      const r = bienvenueModule(BIENVENUE).calcul({ prix, valeur, ville, annee, premiere });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      const credit = premiere ? ` Crédit d'impôt estimé pour une première habitation : ${srvD(r.credit)} (coût net ${srvD(r.net)}).` : "";
      return {
        texte: `Droits de mutation : ${srvD(r.droit)} pour une base d'imposition de ${srvD(r.base)} (${ville === "montreal" ? "Montréal" : "tranches de base"}, exercice ${annee}), soit ${srvN(r.tauxMoyen * 100, 2)} % en moyenne.${credit} Estimation, pas un avis.`,
        donnees: { droit: r.droit, base: r.base, tauxMoyen: Math.round(r.tauxMoyen * 10000) / 10000, tranches: r.lignes.map((l) => ({ de: l.de, a: l.a, taux: l.taux, montant: Math.round(l.montant * 100) / 100 })), credit: r.credit, net: r.net, exercice: annee, ville },
      };
    },
  },
  {
    nom: "comparer_voiture_electrique_essence",
    description:
      "Compare le coût de rouler en voiture électrique et en voiture à essence : coût au 100 km, coût par année, économie annuelle et, si un surcoût d'achat est donné, le nombre d'années pour l'amortir. " +
      "Consommations en L/100 km (essence) et kWh/100 km (électrique) ; prix de l'essence en $/L ; prix de l'électricité en ¢/kWh (par défaut la première tranche du tarif D d'Hydro-Québec, taxes en sus si « taxes » est vrai, ce qui est le cas par défaut). " +
      "Assurance, entretien et revente ne sont pas comptés. Utiliser seulement avec les valeurs données par la personne.",
    schema: {
      type: "object",
      properties: {
        distance_km: { type: "number", description: "Distance parcourue par année, en kilomètres." },
        essence_l100: { type: "number", description: "Consommation de la voiture à essence, en L/100 km." },
        prix_litre: { type: "number", description: "Prix de l'essence en $/L." },
        elec_kwh100: { type: "number", description: "Consommation de la voiture électrique, en kWh/100 km." },
        prix_kwh_cents: { type: "number", description: "Prix de l'électricité en ¢/kWh (par défaut le tarif D, première tranche)." },
        taxes: { type: "boolean", description: "Ajouter la TPS et la TVQ au prix de l'électricité (vrai par défaut)." },
        surcout: { type: "number", description: "Surcoût d'achat de la voiture électrique en dollars (facultatif)." },
      },
      required: ["distance_km", "essence_l100", "prix_litre", "elec_kwh100"],
      additionalProperties: false,
    },
    executer(args) {
      const o = { km: borne(args, "distance_km", true, 0, 1e6), l100: borne(args, "essence_l100", true, 0.1, 100), prixL: borne(args, "prix_litre", true, 0, 20), kwh100: borne(args, "elec_kwh100", true, 0.1, 200), cents: borne(args, "prix_kwh_cents", false, 0, 1000, TARIF_D.tranche1), taxes: booleen(args, "taxes", true), surcout: borne(args, "surcout", false, 0, 1e7, 0) };
      const r = voitureModule().calcul(o), c = (x) => Math.round(x * 100) / 100;
      const amort = o.surcout > 0 ? (r.annees === null ? " Le surcoût ne s'amortit pas à ce rythme." : ` Le surcoût de ${srvD(o.surcout)} s'amortit en ${srvN(r.annees, 1)} an(s).`) : "";
      return {
        texte: `Au 100 km : ${srvD(r.ess100)} en essence contre ${srvD(r.el100)} en électrique. Par année (${srvN(o.km, 0)} km) : ${srvD(r.essAn)} contre ${srvD(r.elAn)}, soit ${r.economie >= 0 ? "une économie de " + srvD(r.economie) : "un surcoût de " + srvD(-r.economie)} avec l'électrique.${amort} Électricité : ${srvN(o.cents, 3)} ¢/kWh${o.taxes ? " taxes en sus" : ""}.`,
        donnees: { essence100: c(r.ess100), electrique100: c(r.el100), essenceAn: c(r.essAn), electriqueAn: c(r.elAn), economieAn: c(r.economie), anneesAmortissement: r.annees === null ? null : Math.round(r.annees * 10) / 10 },
      };
    },
  },
  {
    nom: "comparer_frais_de_garde",
    description:
      "Estime le crédit d'impôt remboursable du Québec pour frais de garde d'enfants (taux de 67 % à 78 % selon le revenu familial, plafonds de frais par enfant) pour un service de garde NON subventionné, et le compare au tarif d'un CPE ou d'une garderie subventionnée (contribution réduite par jour, sans crédit). " +
      "Rend le coût net par année et par mois des deux options et l'écart. Enfants admissibles : moins de 14 ans à partir de 2026. La déduction fédérale pour frais de garde n'est pas calculée. Estimation, pas un conseil fiscal.",
    schema: {
      type: "object",
      properties: {
        revenu: { type: "number", description: "Revenu familial annuel en dollars." },
        enfants_moins_7: { type: "integer", description: "Nombre d'enfants de moins de 7 ans (1 par défaut)." },
        enfants_7_13: { type: "integer", description: "Nombre d'autres enfants admissibles, de 7 à 13 ans (0 par défaut)." },
        frais: { type: "number", description: "Frais de garde payés par année en service non subventionné, en dollars." },
        jours: { type: "integer", description: "Jours de service par année au CPE (260 par défaut)." },
      },
      required: ["revenu", "frais"],
      additionalProperties: false,
    },
    executer(args) {
      const a = args.enfants_moins_7 === undefined ? 1 : entier(args, "enfants_moins_7", true, 0, 20), b = args.enfants_7_13 === undefined ? 0 : entier(args, "enfants_7_13", true, 0, 20);
      if (a + b < 1) throw MCP_ERREUR_OUTIL("Il faut au moins un enfant.");
      const r = gardeModule(GARDE).comparer({ revenu: borne(args, "revenu", true, 0, 1e8), moins7: a, autres: b, frais: borne(args, "frais", true, 0, 1e6), jours: args.jours === undefined ? 260 : entier(args, "jours", true, 1, 366) }), c = r.credit, d = (x) => Math.round(x * 100) / 100;
      return {
        texte: `Crédit d'impôt du Québec : ${srvD(c.credit)} (taux de ${srvN(c.taux * 100, 0)} % sur ${srvD(c.admis)} de frais retenus). Service non subventionné : ${srvD(c.net)} par année après le crédit (${srvD(c.net / 12)} par mois). CPE à ${srvN(GARDE.cpe.tarifJour)} $ par jour : ${srvD(r.cpe.annuel)} par année (${srvD(r.cpe.mensuel)} par mois). ${r.ecart > 0 ? "Le CPE coûte " + srvD(r.ecart) + " de moins par année." : r.ecart < 0 ? "Le service non subventionné coûte " + srvD(-r.ecart) + " de moins par année." : "Même coût."} Estimation (barème ${GARDE.annee}).`,
        donnees: { taux: c.taux, fraisRetenus: d(c.admis), plafond: c.plafond, credit: d(c.credit), coutNetNonSubventionne: d(c.net), coutCpe: d(r.cpe.annuel), ecart: d(r.ecart), annee: GARDE.annee },
      };
    },
  },
  {
    nom: "calculer_droits_celi",
    description:
      "Estime les droits de cotisation au CELI (compte d'épargne libre d'impôt) ou au CELIAPP (première propriété). " +
      "« produit » = « celi » : selon l'année de naissance (les droits commencent à 18 ans, au plus tôt en 2009), l'année d'arrivée au Canada si elle est plus tardive, le total cotisé à vie (année en cours comprise) et le total retiré avant l'année en cours ; les retraits de l'année en cours ne sont remis qu'au 1er janvier suivant. " +
      "« produit » = « celiapp » : selon l'année d'ouverture (2023 ou après) et le total cotisé ou transféré (estimation prudente, sans historique année par année). " +
      "Les droits exacts sont dans Mon dossier de l'Agence du revenu du Canada.",
    schema: {
      type: "object",
      properties: {
        produit: { type: "string", enum: ["celi", "celiapp"], description: "« celi » (par défaut) ou « celiapp »." },
        naissance: { type: "integer", description: "CELI : année de naissance." },
        arrivee: { type: "integer", description: "CELI : année d'arrivée au Canada (facultatif)." },
        cotise: { type: "number", description: "Total cotisé à vie en dollars, année en cours comprise (CELI ou CELIAPP)." },
        retraits_avant: { type: "number", description: "CELI : total retiré avant l'année en cours, en dollars." },
        retraits_annee: { type: "number", description: "CELI : retiré durant l'année en cours, en dollars." },
        ouverture: { type: "integer", description: "CELIAPP : année d'ouverture du premier CELIAPP." },
        annee: { type: "integer", description: "Année du calcul (par défaut l'année de la table)." },
      },
      additionalProperties: false,
    },
    executer(args) {
      const produit = choix(args, "produit", ["celi", "celiapp"], "celi"), annee = args.annee === undefined || args.annee === null ? CELI.annee : entier(args, "annee", true, 2009, 2200), cotise = borne(args, "cotise", false, 0, 1e9, 0);
      if (produit === "celiapp") {
        const ouverture = entier(args, "ouverture", true, 2000, 2200);
        if (ouverture > annee) throw MCP_ERREUR_OUTIL("L'ouverture est après l'année du calcul.");
        const r = celiModule(CELI).celiapp({ ouverture, annee, cotise });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `Droits de participation au CELIAPP estimés à ${srvD(r.disponibles)} en ${annee} (droits de l'année : ${srvD(r.droitsAnnee)} ; il reste ${srvD(r.restantVie)} avant le plafond à vie de ${srvD(CELI.celiapp.vie)}).${r.excedent > 0 ? " Attention : " + srvD(r.excedent) + " de cotisations dépassent les droits estimés." : ""} Estimation prudente.`, donnees: { disponibles: r.disponibles, droitsAnnee: r.droitsAnnee, restantVie: r.restantVie, excedent: r.excedent, annee } };
      }
      const naissance = entier(args, "naissance", true, 1900, 2200), arrivee = args.arrivee === undefined || args.arrivee === null ? 0 : entier(args, "arrivee", true, 1900, 2200);
      if (naissance > annee || arrivee > annee) throw MCP_ERREUR_OUTIL("La naissance ou l'arrivée est après l'année du calcul.");
      const r = celiModule(CELI).droits({ naissance, arrivee, annee, cotise, retraitsAvant: borne(args, "retraits_avant", false, 0, 1e9, 0), retraitsCetteAnnee: borne(args, "retraits_annee", false, 0, 1e9, 0) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return {
        texte: r.disponibles >= 0 ? `Droits de cotisation au CELI estimés à ${srvD(r.disponibles)} en ${annee} (droits cumulés depuis ${r.debut} : ${srvD(r.cumul)} ; plafond de ${annee} : ${srvD(r.plafondAnnee)}). Vérifiez dans Mon dossier de l'ARC.` : `Cotisations de ${srvD(-r.disponibles)} au-delà des droits estimés : l'ARC impose 1 % par mois sur l'excédent.`,
        donnees: { disponibles: r.disponibles, cumul: r.cumul, depuis: r.debut, plafondAnnee: r.plafondAnnee, auPremierJanvier: r.auPremierJanvier, annee },
      };
    },
  },
  {
    nom: "partager_facture",
    description:
      "Partage une dépense entre plusieurs personnes (voyage, colocation, souper) : à partir de ce que chacune a payé et de sa part (1 = part égale, 0,5 = demi-part), rend le solde de chacune et le NOMBRE MINIMAL de virements pour que tout le monde soit quitte. " +
      "Deux à 16 personnes. Rien n'est gardé. Utiliser seulement avec les montants donnés par la personne.",
    schema: {
      type: "object",
      properties: {
        personnes: {
          type: "array",
          minItems: 2,
          maxItems: 16,
          description: "Les personnes qui partagent.",
          items: {
            type: "object",
            properties: { nom: { type: "string", description: "Prénom ou surnom." }, paye: { type: "number", description: "Montant payé par cette personne, en dollars (0 si rien)." }, parts: { type: "number", description: "Part de la dépense (1 par défaut)." } },
            required: ["nom", "paye"],
            additionalProperties: false,
          },
        },
      },
      required: ["personnes"],
      additionalProperties: false,
    },
    executer(args) {
      if (!Array.isArray(args.personnes)) throw MCP_ERREUR_OUTIL("« personnes » doit être une liste.");
      const P = args.personnes.map((p, i) => {
        if (!p || typeof p !== "object") throw MCP_ERREUR_OUTIL(`La personne ${i + 1} est invalide.`);
        const paye = borne(p, "paye", true, 0, 1e9), poids = borne(p, "parts", false, 1e-6, 1e6, 1);
        return { nom: String(p.nom === undefined ? "Personne " + (i + 1) : p.nom).slice(0, 40), paye, poids };
      });
      const r = partageModule().calculer(P);
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      const nomDe = (i) => P[i].nom, d = (c) => srvD(c / 100);
      const lignes = P.map((p, i) => `${p.nom} a payé ${d(r.paye[i])}, sa part est de ${d(r.dues[i])} : ${r.solde[i] > 0 ? "on lui doit " + d(r.solde[i]) : r.solde[i] < 0 ? "il ou elle doit " + d(-r.solde[i]) : "quitte"}.`);
      const vir = r.virements.map((v) => `${nomDe(v.de)} → ${nomDe(v.a)} : ${d(v.cents)}`);
      return {
        texte: `Total des dépenses : ${d(r.totalCents)}. ${lignes.join(" ")} ${vir.length ? "Virements (" + vir.length + ") : " + vir.join(" ; ") + "." : "Tout le monde est déjà quitte."}`,
        donnees: { total: r.totalCents / 100, soldes: P.map((p, i) => ({ nom: p.nom, paye: r.paye[i] / 100, part: r.dues[i] / 100, solde: r.solde[i] / 100 })), virements: r.virements.map((v) => ({ de: nomDe(v.de), a: nomDe(v.a), montant: v.cents / 100 })) },
      };
    },
  },
  {
    nom: "calculer_dates",
    description:
      "Calcul de dates au calendrier grégorien. « mode » = « age » : âge exact en années, mois et jours à partir d'une date de naissance (et d'une date de référence, aujourd'hui par défaut), avec le prochain anniversaire. " +
      "« mode » = « entre » : nombre de jours (semaines, mois) entre deux dates. « mode » = « ajouter » : une date plus ou moins N jours, semaines, mois ou années (N négatif pour reculer). Dates au format AAAA-MM-JJ, entre 1900 et 2200.",
    schema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["age", "entre", "ajouter"], description: "Le calcul voulu." },
        date: { type: "string", description: "age : date de naissance ; entre : première date ; ajouter : date de départ (AAAA-MM-JJ)." },
        date2: { type: "string", description: "age : date de référence (facultatif, aujourd'hui par défaut) ; entre : seconde date." },
        nombre: { type: "integer", description: "ajouter : nombre à ajouter (négatif pour reculer)." },
        unite: { type: "string", enum: ["jours", "semaines", "mois", "ans"], description: "ajouter : l'unité (jours par défaut)." },
      },
      required: ["mode", "date"],
      additionalProperties: false,
    },
    executer(args) {
      const mode = choix(args, "mode", ["age", "entre", "ajouter"]), date = dateArg(args, "date", true), D = datesModule();
      const pl = (n, u, p) => `${n} ${n > 1 ? p || u + "s" : u}`;
      if (mode === "age") {
        const r = D.age(date, dateArg(args, "date2", false) || new Date().toISOString().slice(0, 10));
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `${pl(r.ans, "an")}, ${pl(r.mois, "mois", "mois")} et ${pl(r.jours, "jour")} (${srvN(r.totalJours, 0)} jours). Prochain anniversaire : ${srvJour(r.prochain)}, dans ${pl(r.joursAvant, "jour")} (${r.ageProchain} ans).`, donnees: { ans: r.ans, mois: r.mois, jours: r.jours, totalJours: r.totalJours, prochainAnniversaire: r.prochain, joursAvant: r.joursAvant } };
      }
      if (mode === "entre") {
        const r = D.entre(date, dateArg(args, "date2", true));
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `${pl(r.jours, "jour")} entre le ${srvJour(r.debut)} et le ${srvJour(r.fin)} : ${pl(r.semaines, "semaine")}${r.resteJours ? " et " + pl(r.resteJours, "jour") : ""}, ou ${r.ans ? pl(r.ans, "an") + ", " : ""}${pl(r.mois, "mois", "mois")} et ${pl(r.joursEcart, "jour")}.`, donnees: { jours: r.jours, semaines: r.semaines, ans: r.ans, mois: r.mois, joursEcart: r.joursEcart } };
      }
      const n = entier(args, "nombre", true, -1e6, 1e6), unite = choix(args, "unite", ["jours", "semaines", "mois", "ans"], "jours"), r = D.ajouter(date, n, unite);
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `${srvJour(date)} ${n >= 0 ? "plus" : "moins"} ${Math.abs(n)} ${unite} : ${srvJour(r.date)} (${r.jourSemaine}).`, donnees: { date: r.date, jourSemaine: r.jourSemaine } };
    },
  },
  // ----- Lot 2 -----
  {
    nom: "calculer_augmentation_loyer",
    description:
      "Estime l'augmentation de loyer d'un logement au Québec selon la méthode du Tribunal administratif du logement (TAL) pour les avis de modification de bail donnés à compter du 1er janvier 2026 : pourcentage de base (IPC du Québec, moyenne sur trois ans), pourcentage distinct pour la part du loyer qui paie des services aux aînés, ajustement si la hausse des taxes ou des assurances de l'immeuble dépasse le pourcentage de base, et 5 % des dépenses d'immobilisation, répartis par logement. " +
      "Le loyer est mensuel ; « bail » est l'année de la période du bail renouvelé (2026 : du 2 avril 2026 au 1er avril 2027 ; 2025 : du 2 avril 2025 au 1er avril 2026). C'est une estimation : locateur et locataire peuvent s'entendre sur autre chose, et l'outil officiel du TAL fait foi. Utiliser seulement avec les montants donnés.",
    schema: {
      type: "object",
      properties: {
        loyer: { type: "number", description: "Loyer mensuel actuel en dollars." },
        bail: { type: "integer", description: "Période du bail renouvelé : 2026 (par défaut) ou 2025." },
        services: { type: "number", description: "Part du loyer par mois qui paie des services rattachés à la personne (aînés), en dollars (0 par défaut)." },
        taxes_avant: { type: "number", description: "Taxes foncières de l'immeuble, année précédente, en dollars." },
        taxes_apres: { type: "number", description: "Taxes foncières de l'immeuble, cette année, en dollars." },
        assurances_avant: { type: "number", description: "Assurances de l'immeuble, année précédente, en dollars." },
        assurances_apres: { type: "number", description: "Assurances de l'immeuble, cette année, en dollars." },
        immobilisations: { type: "number", description: "Dépenses d'immobilisation (travaux majeurs), coût total en dollars." },
        logements: { type: "integer", description: "Nombre de logements de l'immeuble (1 par défaut)." },
      },
      required: ["loyer"],
      additionalProperties: false,
    },
    executer(args) {
      const bail = args.bail === undefined || args.bail === null ? TAL.annee : entier(args, "bail", true, 2000, 2200);
      const r = loyerModule(TAL).calcul({ loyer: borne(args, "loyer", true, 1, 1e6), annee: bail, services: borne(args, "services", false, 0, 1e6, 0), taxesAvant: borne(args, "taxes_avant", false, 0, 1e10, 0), taxesApres: borne(args, "taxes_apres", false, 0, 1e10, 0), assurAvant: borne(args, "assurances_avant", false, 0, 1e10, 0), assurApres: borne(args, "assurances_apres", false, 0, 1e10, 0), immo: borne(args, "immobilisations", false, 0, 1e10, 0), logements: args.logements === undefined || args.logements === null ? 1 : entier(args, "logements", true, 1, 10000) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      const c = (x) => Math.round(x * 100) / 100;
      return { texte: `Nouveau loyer estimé : ${srvD(r.nouveau)} par mois, soit ${srvD(r.total)} (${srvN(r.pourcentage * 100, 1)} %) de plus : pourcentage de base ${srvN(r.pourcentageBase * 100, 1)} % = ${srvD(r.base)}${r.services ? ", services " + srvD(r.services) : ""}${r.taxes ? ", taxes " + srvD(r.taxes) : ""}${r.assurances ? ", assurances " + srvD(r.assurances) : ""}${r.immobilisation ? ", immobilisations " + srvD(r.immobilisation) : ""}. Estimation, pas le calcul officiel du TAL.`, donnees: { nouveauLoyer: c(r.nouveau), augmentation: c(r.total), pourcentage: Math.round(r.pourcentage * 10000) / 10000, base: c(r.base), services: c(r.services), taxes: c(r.taxes), assurances: c(r.assurances), immobilisation: c(r.immobilisation), periode: r.periode.annee } };
    },
  },
  {
    nom: "calculer_rqap",
    description:
      "Estime les semaines et les prestations brutes du Régime québécois d'assurance parentale (RQAP) selon le revenu annuel assurable (au moins 2 000 $, plafonné au maximum assurable), le régime (« base » : longue durée, ou « particulier » : courte durée) et le parent (« naissance » : maternité ; « autre » : paternité). " +
      "Rend chaque type de prestation (semaines, pourcentage, montant hebdomadaire), le total et la cotisation annuelle du salarié. Les semaines additionnelles, naissances multiples, parent seul, adoption et majoration pour faible revenu ne sont pas calculés. Estimation : le simulateur du RQAP fait foi.",
    schema: {
      type: "object",
      properties: {
        revenu: { type: "number", description: "Revenu annuel assurable en dollars." },
        regime: { type: "string", enum: ["base", "particulier"], description: "Régime : « base » (par défaut) ou « particulier »." },
        parent: { type: "string", enum: ["naissance", "autre"], description: "« naissance » (par défaut) : le parent qui a donné naissance ; « autre » : l'autre parent." },
        semaines_parentales: { type: "integer", description: "Semaines parentales partageables prises par ce parent (par défaut toutes : 32 en régime de base, 25 en régime particulier)." },
      },
      required: ["revenu"],
      additionalProperties: false,
    },
    executer(args) {
      const r = rqapModule(RQAP).calcul({ revenu: borne(args, "revenu", true, 2000, 1e8), regime: choix(args, "regime", ["base", "particulier"], "base"), parent: choix(args, "parent", ["naissance", "autre"], "naissance"), parentales: args.semaines_parentales === undefined || args.semaines_parentales === null ? undefined : entier(args, "semaines_parentales", true, 0, 32) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `Prestations brutes estimées : ${srvD(r.total)} sur ${r.semaines} semaines (${r.regime.nom}). ${r.lignes.map((l) => `${l.nom} : ${l.semaines} sem. à ${srvN(l.pourcentage * 100, 0)} % = ${srvD(l.hebdo)} par semaine`).join(" ; ")}. Revenu hebdomadaire moyen retenu : ${srvD(r.hebdoMoyen)}. Estimation.`, donnees: { total: r.total, semaines: r.semaines, hebdoMoyen: Math.round(r.hebdoMoyen * 100) / 100, cotisationSalarie: r.cotisation, prestations: r.lignes.map((l) => ({ nom: l.nom, semaines: l.semaines, pourcentage: l.pourcentage, hebdo: l.hebdo, total: l.total })) } };
    },
  },
  {
    nom: "calculer_assurance_emploi",
    description:
      "Estime la prestation hebdomadaire de base de l'assurance-emploi (prestations régulières) : 55 % de la rémunération hebdomadaire moyenne assurable, jusqu'au maximum de la rémunération annuelle assurable (rend aussi ce maximum et la prestation maximale). " +
      "« periode » = « annuel » si le montant est annuel (divisé par 52), « hebdomadaire » s'il est déjà une moyenne par semaine. Le nombre de semaines, le supplément familial et l'impôt ne sont pas calculés. Estimation.",
    schema: {
      type: "object",
      properties: {
        remuneration: { type: "number", description: "Rémunération assurable moyenne en dollars." },
        periode: { type: "string", enum: ["annuel", "hebdomadaire"], description: "« annuel » (par défaut) ou « hebdomadaire »." },
      },
      required: ["remuneration"],
      additionalProperties: false,
    },
    executer(args) {
      const r = aeModule(AE).calcul({ remuneration: borne(args, "remuneration", true, 0, 1e8), periode: choix(args, "periode", ["annuel", "hebdomadaire"], "annuel") });
      return { texte: `Prestation hebdomadaire de base estimée : ${srvD(r.prestation)} (${srvN(AE.taux * 100, 0)} % de ${srvD(r.assurable)} de rémunération hebdomadaire assurable${r.plafonne ? ", plafonnée" : ""} ; maximum ${srvD(AE.maximumHebdo)} par semaine, maximum annuel assurable ${srvD(AE.maximumAssurable)}). Avant impôt. Estimation.`, donnees: { prestationHebdo: r.prestation, remunerationHebdoAssurable: Math.round(r.assurable * 100) / 100, plafonnee: r.plafonne, maximumHebdo: AE.maximumHebdo, maximumAssurable: AE.maximumAssurable } };
    },
  },
  {
    nom: "calculer_allocations_enfants",
    description:
      "Estime les allocations pour enfants. « programme » = « ace » : l'Allocation canadienne pour enfants (fédérale, non imposable) selon le revenu familial net rajusté de l'année de base et le nombre d'enfants de moins de 6 ans et de 6 à 17 ans. " +
      "« programme » = « allocation_famille » : l'Allocation famille du Québec selon le revenu familial, la situation (« couple » ou « monoparentale »), le nombre d'enfants de moins de 18 ans, dont ceux de 4 à 16 ans (fournitures scolaires) et handicapés. Montants de la période de versement de juillet à juin en cours ; la garde partagée n'est pas calculée. Estimation.",
    schema: {
      type: "object",
      properties: {
        programme: { type: "string", enum: ["ace", "allocation_famille"], description: "« ace » ou « allocation_famille »." },
        revenu: { type: "number", description: "Revenu familial de l'année de base, en dollars." },
        enfants_moins_6: { type: "integer", description: "ace : enfants de moins de 6 ans." },
        enfants_6_17: { type: "integer", description: "ace : enfants de 6 à 17 ans." },
        famille: { type: "string", enum: ["couple", "monoparentale"], description: "allocation_famille : situation (« couple » par défaut)." },
        enfants: { type: "integer", description: "allocation_famille : enfants de moins de 18 ans." },
        enfants_4_16: { type: "integer", description: "allocation_famille : dont enfants de 4 à 16 ans." },
        enfants_handicapes: { type: "integer", description: "allocation_famille : dont enfants handicapés." },
      },
      required: ["programme", "revenu"],
      additionalProperties: false,
    },
    executer(args) {
      const programme = choix(args, "programme", ["ace", "allocation_famille"]), revenu = borne(args, "revenu", true, 0, 1e9), E = enfantsModule(ENFANTS), ent = (k, d) => (args[k] === undefined || args[k] === null ? d : entier(args, k, true, 0, 50));
      if (programme === "ace") {
        const r = E.ace({ revenu, moins6: ent("enfants_moins_6", 0), de6a17: ent("enfants_6_17", 0) });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `ACE estimée à ${srvD(r.annuel)} par année (${srvD(r.mensuel)} par mois), ${ENFANTS.periode} ; maximum ${srvD(r.maximum)}, réduction ${srvD(r.reduction)}. Non imposable. Estimation.`, donnees: { annuel: r.annuel, mensuel: r.mensuel, maximum: r.maximum, reduction: Math.round(r.reduction * 100) / 100, periode: ENFANTS.periode } };
      }
      const r = E.af({ revenu, famille: choix(args, "famille", ["couple", "monoparentale"], "couple"), enfants: ent("enfants", 0), scolaires: ent("enfants_4_16", 0), handicapes: ent("enfants_handicapes", 0) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `Allocation famille estimée à ${srvD(r.total)} par année, ${ENFANTS.periode} : allocation de base ${srvD(r.base)} (${srvD(r.mensuelBase)} par mois)${r.scolaire ? ", fournitures scolaires " + srvD(r.scolaire) : ""}${r.handicap ? ", enfant handicapé " + srvD(r.handicap) : ""}. Estimation.`, donnees: { total: r.total, base: r.base, mensuelBase: r.mensuelBase, scolaire: r.scolaire, handicap: r.handicap, periode: ENFANTS.periode } };
    },
  },
  {
    nom: "calculer_remboursement_maison_neuve",
    description:
      "Estime les remboursements de TPS et de TVQ pour l'achat d'une habitation neuve au Québec : remboursement de la TPS pour habitations neuves (36 % de la TPS, jusqu'à 6 300 $, valeur d'au plus 350 000 $, nul à 450 000 $), remboursement de la TPS pour les acheteurs d'une première habitation (toute la TPS jusqu'à 50 000 $, valeur d'au plus 1 million, nul à 1,5 million) et remboursement partiel de la TVQ (50 % jusqu'à environ 9 975 $, valeur d'au plus 200 000 $, nul à 300 000 $, résidence principale). " +
      "Le prix est celui du contrat, taxes non comprises ; la juste valeur marchande, si donnée, sert aux seuils. Estimation, l'habitation étant supposée admissible : les formulaires de l'ARC et de Revenu Québec font foi.",
    schema: {
      type: "object",
      properties: {
        prix: { type: "number", description: "Prix d'achat, taxes non comprises, en dollars." },
        valeur: { type: "number", description: "Juste valeur marchande en dollars (facultatif : le prix par défaut)." },
        premiere: { type: "boolean", description: "Première habitation de l'acheteur (faux par défaut)." },
      },
      required: ["prix"],
      additionalProperties: false,
    },
    executer(args) {
      const r = maisonModule(MAISON).calcul({ prix: borne(args, "prix", true, 1, 1e10), valeur: borne(args, "valeur", false, 0, 1e10, 0), premiere: booleen(args, "premiere", false) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `Remboursements estimés : ${srvD(r.total)} (TPS ${srvD(r.federal)} dont ${srvD(r.rhn)} habitations neuves et ${srvD(r.premiere)} première habitation ; TVQ ${srvD(r.quebec)}), sur ${srvD(r.tps)} de TPS et ${srvD(r.tvq)} de TVQ ; valeur marchande retenue ${srvD(r.valeur)}. Taxes nettes : ${srvD(r.net)}. Estimation.`, donnees: { tps: r.tps, tvq: r.tvq, remboursementHabitationNeuve: r.rhn, remboursementPremiereHabitation: r.premiere, remboursementTpsTotal: r.federal, remboursementTvq: r.quebec, total: r.total, taxesNettes: r.net } };
    },
  },
  {
    nom: "convertir_heure_reunion",
    description:
      "Convertit l'heure d'une réunion entre plusieurs villes, passage à l'heure avancée compris (les dates de changement diffèrent entre l'Amérique du Nord et l'Europe). Donner la date (AAAA-MM-JJ), l'heure (HH:MM) dans la ville de départ, la ville de départ et jusqu'à 4 autres villes ; rend l'heure locale de chacune, le décalage UTC, si l'heure avancée est en vigueur, si c'est le jour même, la veille ou le lendemain, si c'est pendant les heures de bureau (8 h à 18 h) et les heures de départ où tout le monde est en heures de bureau. " +
      "Villes (identifiants) : " + fuseauxModule().VILLES.map((v) => v.id).join(", ") + ".",
    schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date de la réunion, AAAA-MM-JJ (aujourd'hui par défaut, en UTC)." },
        heure: { type: "string", description: "Heure de la réunion chez la ville de départ, HH:MM (24 h)." },
        ville_depart: { type: "string", enum: fuseauxModule().VILLES.map((v) => v.id), description: "Ville de départ." },
        villes: { type: "array", minItems: 1, maxItems: 4, description: "Les autres villes.", items: { type: "string", enum: fuseauxModule().VILLES.map((v) => v.id) } },
      },
      required: ["heure", "ville_depart", "villes"],
      additionalProperties: false,
    },
    executer(args) {
      const K = fuseauxModule(), jour = dateArg(args, "date", false) || new Date().toISOString().slice(0, 10), heure = String(args.heure === undefined ? "" : args.heure);
      if (!/^\d{1,2}:\d{2}$/.test(heure) || +heure.split(":")[0] > 23 || +heure.split(":")[1] > 59) throw MCP_ERREUR_OUTIL("« heure » doit être au format HH:MM.");
      if (!Array.isArray(args.villes) || args.villes.length < 1 || args.villes.length > 4) throw MCP_ERREUR_OUTIL("« villes » doit être une liste de 1 à 4 villes.");
      const o = { jour, heure, depart: args.ville_depart, villes: args.villes }, r = K.convertir(o);
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      const f = K.fenetres(o);
      return { texte: `${r.depart.heure} à ${r.depart.nom} le ${srvJour(r.depart.jour)} (${K.etiquette(r.depart.decalage)}${r.depart.avancee ? ", heure avancée" : ""}) : ${r.lignes.map((x) => `${x.heure} à ${x.nom}${x.deltaJour > 0 ? " (le lendemain)" : x.deltaJour < 0 ? " (la veille)" : ""}, ${K.etiquette(x.decalage)}${x.avancee ? " heure avancée" : ""}, ${x.bureau ? "heures de bureau" : "hors des heures de bureau"}`).join(" ; ")}.${r.existe ? "" : " Cette heure n'existe pas (passage à l'heure avancée) : l'heure suivante est retenue."}${r.repete ? " Cette heure se répète (fin de l'heure avancée) : la première est retenue." : ""} Heures de départ où tout le monde est entre 8 h et 18 h : ${f.length ? f[0] + " à " + f[f.length - 1] : "aucune"}.`, donnees: { depart: r.depart, villes: r.lignes.map((x) => ({ ville: x.id, jour: x.jour, heure: x.heure, decalageMinutes: x.decalage, heureAvancee: x.avancee, heuresDeBureau: x.bureau })), heureExiste: r.existe, heureRepetee: r.repete, departsOuToutLeMondeTravaille: f } };
    },
  },
  {
    nom: "calculer_vacances_feries",
    description:
      "Calcule l'indemnité de vacances au Québec (normes du travail) : 4 % du salaire brut gagné pendant l'année de référence (1er mai au 30 avril) pour moins de trois ans de service continu, 6 % à partir de trois ans ; ou la paie d'un jour férié chômé et payé (1/20 du salaire gagné pendant les 4 dernières semaines complètes de paie, heures supplémentaires exclues) ; ou la liste des jours fériés d'une année. " +
      "« quoi » = « vacances » (donner « salaire » et « service » : moins1, 1a3 ou 3plus, et « mois_service » si moins d'un an), « ferie » (donner « salaire_4_semaines ») ou « liste_feries » (donner « annee »). Estimation : la convention collective, la commission et d'autres cas ont d'autres règles ; pas un avis juridique.",
    schema: {
      type: "object",
      properties: {
        quoi: { type: "string", enum: ["vacances", "ferie", "liste_feries"], description: "Ce qu'il faut calculer." },
        salaire: { type: "number", description: "(vacances) Salaire brut gagné pendant l'année de référence, en dollars." },
        service: { type: "string", enum: ["moins1", "1a3", "3plus"], description: "(vacances) Service continu à la fin de l'année de référence : moins d'un an, 1 an à moins de 3 ans, 3 ans ou plus." },
        mois_service: { type: "integer", description: "(vacances, moins d'un an) Mois complets de service, de 0 à 11." },
        salaire_4_semaines: { type: "number", description: "(ferie) Salaire gagné pendant les 4 dernières semaines complètes de paie, heures supplémentaires exclues, en dollars." },
        annee: { type: "integer", description: "(liste_feries) Année, de 1900 à 2100." },
      },
      required: ["quoi"],
      additionalProperties: false,
    },
    executer(args) {
      const K = vacancesModule(VACANCES), quoi = choix(args, "quoi", ["vacances", "ferie", "liste_feries"], undefined);
      if (quoi === "vacances") {
        const r = K.vacances({ salaire: borne(args, "salaire", true, 0, 1e8), service: choix(args, "service", ["moins1", "1a3", "3plus"], "1a3"), mois: entier(args, "mois_service", false, 0, 11) });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `Indemnité de vacances : ${srvD(r.indemnite)} (${srvP(r.taux, 0)} du salaire brut de l'année de référence, ${r.palier.nom}). ${r.semaines === null ? `Droit à ${r.jours} jour(s) de vacances (1 jour par mois complet, au plus 2 semaines).` : `${r.semaines} semaines continues de vacances, environ ${srvD(r.parSemaine)} par semaine.`} Estimation, normes du travail.`, donnees: { taux: r.taux, indemnite: r.indemnite, semaines: r.semaines, jours: r.jours === undefined ? null : r.jours, parSemaine: r.parSemaine === undefined ? null : r.parSemaine } };
      }
      if (quoi === "ferie") {
        const s = borne(args, "salaire_4_semaines", true, 0, 1e7), r = K.ferie({ salaire: s });
        return { texte: `Indemnité d'un jour férié : ${srvD(r.indemnite)} (1/20 de ${srvD(s)} gagnés pendant les ${r.semaines} dernières semaines complètes de paie, heures supplémentaires exclues). Estimation.`, donnees: { indemnite: r.indemnite, fraction: r.fraction } };
      }
      const a = entier(args, "annee", true, 1900, 2100), f = K.feries(a);
      return { texte: `Jours fériés chômés et payés de ${a} au Québec : ${f.map((x) => `${x.nom} : ${srvJour(x.date)}${x.alt ? ` (Vendredi saint) ou ${srvJour(x.alt)} (lundi de Pâques)` : ""}`).join(" ; ")}.`, donnees: { annee: a, feries: f } };
    },
  },
  {
    nom: "calculer_capacite_emprunt",
    description:
      "Estime le prix d'achat maximal d'une propriété au Canada selon le revenu brut annuel du ménage, les paiements mensuels de dettes, la mise de fonds et le taux du contrat : test de résistance fédéral (taux de qualification = le plus élevé de taux + 2 points et 5,25 %), ratios ABD 39 % et ATD 44 %, mise de fonds minimale (5 % de 500 000 $, 10 % du reste, 20 % à partir de 1,5 M$) et prime d'assurance prêt hypothécaire ajoutée au prêt. " +
      "Rend le paiement maximal, le prêt, le prix, les ratios et le paiement au taux du contrat. Frais de notaire, droits de mutation et inspection non comptés. Estimation, pas une préautorisation.",
    schema: {
      type: "object",
      properties: {
        revenu: { type: "number", description: "Revenu brut annuel du ménage en dollars." },
        dettes: { type: "number", description: "Paiements mensuels des dettes (auto, cartes, prêts) en dollars (0 par défaut)." },
        mise_de_fonds: { type: "number", description: "Mise de fonds en dollars." },
        taux: { type: "number", description: "Taux d'intérêt du contrat en pourcentage, par exemple 4.5." },
        amortissement: { type: "integer", description: "Amortissement en années, de 5 à 40 (25 par défaut)." },
        taxes: { type: "number", description: "Taxes foncières et scolaires par année en dollars (3 600 par défaut)." },
        chauffage: { type: "number", description: "Chauffage par mois en dollars (100 par défaut)." },
        copropriete: { type: "number", description: "Frais de copropriété par mois en dollars (0 par défaut)." },
      },
      required: ["revenu", "mise_de_fonds", "taux"],
      additionalProperties: false,
    },
    executer(args) {
      const r = empruntModule(EMPRUNT).calcul({ revenu: borne(args, "revenu", true, 1, 1e7), dettes: borne(args, "dettes", false, 0, 1e7, 0), mise: borne(args, "mise_de_fonds", true, 0, 1e9), taux: borne(args, "taux", true, 0, 30), annees: entier(args, "amortissement", false, 5, 40) || 25, taxes: borne(args, "taxes", false, 0, 1e7, 3600), chauffage: borne(args, "chauffage", false, 0, 1e7, 100), condo: borne(args, "copropriete", false, 0, 1e7, 0) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      if (r.trop) return { texte: "Aucune marge : les taxes, le chauffage et les dettes atteignent déjà les ratios d'endettement ABD (39 %) et ATD (44 %).", donnees: { prix: 0, tauxQualification: r.tauxQualification } };
      return { texte: `Prix d'achat maximal d'environ ${srvD(Math.round(r.prix / 1000) * 1000)} : prêt de ${srvD(r.pret)}${r.prime > 0 ? ` plus une prime d'assurance de ${srvD(r.prime)} (${srvP(r.primeTaux, 2)})` : ""}, mise de fonds de ${srvD(r.mise)} (minimum ${srvD(r.miseMin)}). Taux de qualification ${srvP(r.tauxQualification, 2)} ; paiement maximal ${srvD(r.paiementMax)} par mois (limite : ${r.limite}) ; ABD ${srvP(r.abd, 1)}, ATD ${srvP(r.atd, 1)} ; paiement au taux du contrat environ ${srvD(r.paiementReel)} par mois. Estimation.`, donnees: { prix: r.prix, pret: r.pret, prime: r.prime, pretTotal: r.pretTotal, miseMin: r.miseMin, tauxQualification: r.tauxQualification, paiementMax: r.paiementMax, limite: r.limite, abd: r.abd, atd: r.atd, paiementReel: r.paiementReel, limiteParMise: r.limiteParMise } };
    },
  },
  {
    nom: "rembourser_carte_de_credit",
    description:
      "Calcule la durée et les intérêts pour rembourser le solde d'une carte de crédit, avec le paiement minimum (le plus élevé d'un montant plancher et d'un pourcentage du solde : 3 % et 10 $ par défaut) et, si « paiement » est donné, avec un paiement fixe par mois. " +
      "Intérêt mensuel = taux annuel ÷ 12, sans nouvel achat ni frais ; un paiement fixe qui ne couvre pas l'intérêt mensuel ne rembourse jamais. Estimation.",
    schema: {
      type: "object",
      properties: {
        solde: { type: "number", description: "Solde de la carte en dollars." },
        taux: { type: "number", description: "Taux d'intérêt annuel en pourcentage (19.99 par défaut)." },
        paiement: { type: "number", description: "Paiement fixe par mois en dollars (facultatif)." },
        pourcentage_minimum: { type: "number", description: "Paiement minimum : pourcentage du solde (3 par défaut)." },
        plancher_minimum: { type: "number", description: "Paiement minimum : montant plancher en dollars (10 par défaut)." },
      },
      required: ["solde"],
      additionalProperties: false,
    },
    executer(args) {
      const K = carteModule(), solde = borne(args, "solde", true, 0.01, 1e7), taux = borne(args, "taux", false, 0, 100, 19.99);
      const mn = K.rembourser({ solde, taux, mode: "minimum", pct: borne(args, "pourcentage_minimum", false, 0, 100, 3), plancher: borne(args, "plancher_minimum", false, 0, 1e5, 10) });
      if (!mn.ok) throw MCP_ERREUR_OUTIL(mn.erreur);
      const fx = args.paiement === undefined || args.paiement === null ? null : K.rembourser({ solde, taux, mode: "fixe", paiement: borne(args, "paiement", true, 0.01, 1e7) });
      if (fx && !fx.ok) throw MCP_ERREUR_OUTIL(fx.erreur);
      const dire = (nom, r) => (r.jamais ? `${nom} : jamais remboursé (l'intérêt mensuel est de ${srvD(r.interetMensuel)})` : r.tropLong ? `${nom} : plus de 100 ans` : `${nom} : ${r.mois} mois (${srvN(r.annees, 1)} ans), ${srvD(r.interets)} d'intérêts, ${srvD(r.total)} au total`);
      return { texte: `${dire("Paiement minimum", mn)}${fx ? ` ; ${dire("Paiement fixe", fx)}` : ""}. Estimation, sans nouvel achat.`, donnees: { minimum: mn, fixe: fx } };
    },
  },
  {
    nom: "comparer_chauffage_thermopompe_plinthes",
    description:
      "Compare le coût annuel du chauffage aux plinthes électriques et avec une thermopompe, au tarif D d'Hydro-Québec (tranche à 40 kWh par jour comprise, le chauffage s'ajoutant à l'autre consommation). Donner « chauffage_kwh » (l'électricité de chauffage actuelle, aux plinthes) et, si connu, « autres_kwh » (le reste de la maison), le « cop » (rendement saisonnier : 2,5 par défaut, hypothèse), la « part_thermopompe » (80 % par défaut) et le coût d'installation pour les années d'amortissement. " +
      "Rend les deux coûts, l'économie et les années pour amortir. Estimation : le COP baisse par grand froid.",
    schema: {
      type: "object",
      properties: {
        chauffage_kwh: { type: "number", description: "Électricité de chauffage actuelle aux plinthes, en kWh par année." },
        autres_kwh: { type: "number", description: "Autre consommation de la maison, sans le chauffage, en kWh par année (6 000 par défaut)." },
        cop: { type: "number", description: "Rendement saisonnier de la thermopompe, de 1 à 10 (2,5 par défaut)." },
        part_thermopompe: { type: "number", description: "Part de la chaleur fournie par la thermopompe, en pourcentage (80 par défaut)." },
        installation: { type: "number", description: "Coût de la thermopompe installée en dollars (facultatif)." },
        taxes: { type: "boolean", description: "Ajouter la TPS et la TVQ (vrai par défaut)." },
      },
      required: ["chauffage_kwh"],
      additionalProperties: false,
    },
    executer(args) {
      const r = chauffageModule(TARIF_D).calcul({ chaleur: borne(args, "chauffage_kwh", true, 1, 1e6), autres: borne(args, "autres_kwh", false, 0, 1e6, 6000), cop: borne(args, "cop", false, 1, 10, 2.5), part: borne(args, "part_thermopompe", false, 0, 100, 80) / 100, taxes: booleen(args, "taxes", true), installation: borne(args, "installation", false, 0, 1e6, 0) });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `Aux plinthes : ${srvD(r.plinthes)} par année (${srvN(r.kwhPlinthes, 0)} kWh) ; avec la thermopompe : ${srvD(r.thermopompe)} (${srvN(r.kwhThermopompe, 0)} kWh). ${r.economie >= 0 ? `Économie d'environ ${srvD(r.economie)} par année (${srvN(r.pourcent * 100, 0)} %)` : `La thermopompe coûte ${srvD(-r.economie)} de plus par année`}${r.installation > 0 ? ` ; amortissement : ${r.annees === null ? "jamais à ce rythme" : `${srvN(r.annees, 1)} ans`}` : ""}. Tarif D en vigueur le ${srvJour(TARIF_D.entreEnVigueur)}. Estimation.`, donnees: { plinthes: Math.round(r.plinthes * 100) / 100, thermopompe: Math.round(r.thermopompe * 100) / 100, economie: Math.round(r.economie * 100) / 100, kwhEconomises: Math.round(r.kwhEconomises), annees: r.annees === null ? null : Math.round(r.annees * 10) / 10 } };
    },
  },
  {
    nom: "calculer_interets_composes",
    description:
      "Intérêts composés et objectif d'épargne. « quoi » = « avenir » (le montant final avec un capital, des versements, un taux et une durée : donner « taux » et « annees », et « capital » ou « versement »), « versement » (le versement périodique pour atteindre un « objectif » en « annees ») ou « duree » (le temps pour atteindre un « objectif » avec un « versement » et/ou un « capital »). " +
      "Taux annuel nominal composé « composition » fois par an, versements « versements_par_annee » fois par an, en fin de période, à taux constant, sans impôt ni frais. Estimation, pas un conseil financier.",
    schema: {
      type: "object",
      properties: {
        quoi: { type: "string", enum: ["avenir", "versement", "duree"], description: "Ce qu'il faut calculer." },
        capital: { type: "number", description: "Capital de départ en dollars (0 par défaut)." },
        versement: { type: "number", description: "(avenir, duree) Versement périodique en dollars (0 par défaut)." },
        objectif: { type: "number", description: "(versement, duree) Objectif en dollars." },
        taux: { type: "number", description: "Taux annuel nominal en pourcentage." },
        annees: { type: "integer", description: "(avenir, versement) Durée en années entières, de 1 à 80." },
        versements_par_annee: { type: "integer", enum: [1, 2, 4, 12, 24, 26, 52], description: "Versements par année (12 par défaut)." },
        composition: { type: "integer", enum: [1, 2, 4, 12, 365], description: "Composition par année (12 par défaut)." },
        inflation: { type: "number", description: "(avenir) Inflation annuelle en pourcentage, pour la valeur en dollars d'aujourd'hui (0 par défaut)." },
      },
      required: ["quoi", "taux"],
      additionalProperties: false,
    },
    executer(args) {
      const K = composesModule(), quoi = choix(args, "quoi", ["avenir", "versement", "duree"], undefined), taux = borne(args, "taux", true, 0, 100), capital = borne(args, "capital", false, 0, 1e10, 0);
      const n = choix(args, "versements_par_annee", [1, 2, 4, 12, 24, 26, 52], 12), m = choix(args, "composition", [1, 2, 4, 12, 365], 12);
      if (quoi === "avenir") {
        const r = K.avenir({ capital, versement: borne(args, "versement", false, 0, 1e9, 0), n, taux, m, annees: entier(args, "annees", true, 1, 80), inflation: borne(args, "inflation", false, 0, 50, 0) });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `Montant final : ${srvD(r.final)} (${srvD(r.verse)} versés, ${srvD(r.interets)} d'intérêts)${r.inflation > 0 ? `, soit ${srvD(r.reel)} en dollars d'aujourd'hui` : ""}. Estimation à taux constant, sans impôt.`, donnees: { final: r.final, verse: r.verse, interets: r.interets, reel: r.reel, annuel: r.annuel } };
      }
      const objectif = borne(args, "objectif", true, 0.01, 1e10);
      if (quoi === "versement") {
        const r = K.versement({ objectif, capital, n, taux, m, annees: entier(args, "annees", true, 1, 80) });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: r.atteint ? `Le capital de départ seul atteint l'objectif (${srvD(r.capitalSeul)}).` : `Versement nécessaire : ${srvD(r.versement)} par période (${srvD(r.parAnnee)} par année), ${srvD(r.verse)} versés au total (capital compris), ${srvD(r.interets)} d'intérêts. Estimation.`, donnees: r };
      }
      const r = K.duree({ objectif, capital, versement: borne(args, "versement", false, 0, 1e9, 0), n, taux, m });
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: r.atteint ? "L'objectif est déjà atteint avec le capital de départ." : r.jamais ? "L'objectif n'est jamais atteint à ce rythme." : `L'objectif est atteint après ${r.periodes} versements, soit ${srvN(r.annees, 2)} ans (${srvD(r.verse)} versés au total, capital compris). Estimation.`, donnees: r };
    },
  },
  {
    nom: "calculer_temperature_ressentie",
    description:
      "Température ressentie avec les formules d'Environnement et Changement climatique Canada. « quoi » = « facteur_eolien » (froid et vent : « temperature_c » de 0 °C ou moins et « vent_kmh » ; rend l'indice, le niveau de risque et le temps avant les engelures) ou « humidex » (chaleur et humidité : « temperature_c » et « humidite_pct » ou « point_de_rosee_c » ; rend l'humidex et le niveau de confort). " +
      "Indices de confort pour une personne moyenne, pas un avis de santé. Si l'humidité relative est donnée, le point de rosée est estimé par la formule de Magnus (hors Environnement Canada).",
    schema: {
      type: "object",
      properties: {
        quoi: { type: "string", enum: ["facteur_eolien", "humidex"], description: "Ce qu'il faut calculer." },
        temperature_c: { type: "number", description: "Température de l'air en °C (facteur éolien : de −60 à 0 ; humidex : de −50 à 60)." },
        vent_kmh: { type: "number", description: "(facteur_eolien) Vent en km/h à 10 m de hauteur, de 0 à 200." },
        humidite_pct: { type: "number", description: "(humidex) Humidité relative en pourcentage, de 1 à 100." },
        point_de_rosee_c: { type: "number", description: "(humidex) Point de rosée en °C, à la place de l'humidité relative." },
      },
      required: ["quoi", "temperature_c"],
      additionalProperties: false,
    },
    executer(args) {
      const K = ressentieModule(), quoi = choix(args, "quoi", ["facteur_eolien", "humidex"], undefined);
      if (quoi === "facteur_eolien") {
        const r = K.refroidissement(borne(args, "temperature_c", true, -60, 0), borne(args, "vent_kmh", true, 0, 200));
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `Facteur éolien : ça se ressent comme ${String(r.arrondi).replace("-", "−")}${r.categorie ? ` (${r.categorie}${r.gel ? `, la peau exposée peut geler en ${r.gel}` : ""})` : ""}. Formule ${r.formule} d'Environnement Canada.`, donnees: { facteurEolien: r.arrondi, valeur: r.valeur, categorie: r.categorie, gel: r.gel } };
      }
      const T = borne(args, "temperature_c", true, -50, 60);
      if ((args.humidite_pct === undefined || args.humidite_pct === null) && (args.point_de_rosee_c === undefined || args.point_de_rosee_c === null)) throw MCP_ERREUR_OUTIL("Il faut « humidite_pct » ou « point_de_rosee_c ».");
      const td = args.point_de_rosee_c !== undefined && args.point_de_rosee_c !== null ? borne(args, "point_de_rosee_c", true, -80, 60) : K.pointDeRosee(T, borne(args, "humidite_pct", true, 1, 100));
      const r = K.humidex(T, td);
      if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
      return { texte: `Humidex : ça se ressent comme ${r.arrondi} (point de rosée ${srvN(td, 1)} °C)${r.affiche && r.categorie ? `, ${r.categorie}` : ""}.${r.affiche ? "" : " Environnement Canada n'affiche pas d'humidex sous 20 °C ou quand il dépasse la température de moins d'un degré."}`, donnees: { humidex: r.arrondi, valeur: r.valeur, pointDeRosee: Math.round(td * 10) / 10, categorie: r.categorie, affiche: r.affiche } };
    },
  },
  {
    nom: "calculer_delais_bail",
    description:
      "Dates limites d'un bail de logement au Québec (Code civil, Tribunal administratif du logement). « quoi » = « avis » (la période où donner l'avis de modification du bail du locateur, ou l'avis de non-reconduction du locataire : « type_bail » et « date », le dernier jour du bail ; pour une durée indéterminée la date de la modification ou du départ), « reponse » (la date limite de réponse du locataire : un mois après la « reception » de l'avis) ou « tribunal » (la date limite de la demande du locateur au Tribunal : un mois après la réception du « refus »). " +
      "Des dates seulement, pas un conseil juridique ; la reprise de logement et les autres cas ont d'autres délais.",
    schema: {
      type: "object",
      properties: {
        quoi: { type: "string", enum: ["avis", "reponse", "tribunal"], description: "Ce qu'il faut calculer." },
        qui: { type: "string", enum: ["locateur", "locataire"], description: "(avis) « locateur » : avis de modification (hausse) ; « locataire » : avis de non-reconduction. Par défaut « locateur »." },
        type_bail: { type: "string", enum: ["long", "court", "indetermine", "chambre"], description: "(avis) « long » : 12 mois ou plus (3 à 6 mois) ; « court » : moins de 12 mois (1 à 2 mois) ; « indetermine » (1 à 2 mois) ; « chambre » (10 à 20 jours). Par défaut « long »." },
        date: { type: "string", description: "(avis) Dernier jour du bail, AAAA-MM-JJ (durée indéterminée : date de la modification ou du départ)." },
        aujourdhui: { type: "string", description: "(avis) Aujourd'hui, AAAA-MM-JJ, pour dire où en est la période (facultatif)." },
        reception: { type: "string", description: "(reponse) Date de réception de l'avis par le locataire, AAAA-MM-JJ." },
        refus: { type: "string", description: "(tribunal) Date de réception du refus par le locateur, AAAA-MM-JJ." },
      },
      required: ["quoi"],
      additionalProperties: false,
    },
    executer(args) {
      const K = bailModule(BAIL), quoi = choix(args, "quoi", ["avis", "reponse", "tribunal"], undefined);
      if (quoi === "avis") {
        const type = choix(args, "type_bail", ["long", "court", "indetermine", "chambre"], "long"), qui = choix(args, "qui", ["locateur", "locataire"], "locateur"), r = K.fenetre({ qui, type, date: dateArg(args, "date", true), aujourdhui: dateArg(args, "aujourdhui", false) });
        if (!r.ok) throw MCP_ERREUR_OUTIL(r.erreur);
        return { texte: `${qui === "locateur" ? "L'avis de modification du bail" : "L'avis de non-reconduction du locataire"} (${r.type.nom}) doit être donné entre le ${srvJour(r.tot)} et le ${srvJour(r.tard)}.${r.statut ? ` Aujourd'hui : ${{ avant: "la période n'est pas encore ouverte", dans: "la période est ouverte", apres: "la période est passée" }[r.statut]}.` : ""} Des dates, pas un conseil juridique.`, donnees: { tot: r.tot, tard: r.tard, statut: r.statut || null, type: type } };
      }
      if (quoi === "reponse") {
        const r = K.reponse({ reception: dateArg(args, "reception", true) });
        return { texte: `Le locataire doit répondre au plus tard le ${srvJour(r.limite)} (un mois après la réception) ; sans réponse, il est réputé accepter les modifications. Des dates, pas un conseil juridique.`, donnees: { limite: r.limite } };
      }
      const r = K.tribunal({ refus: dateArg(args, "refus", true) });
      return { texte: `Le locateur doit s'adresser au Tribunal au plus tard le ${srvJour(r.limite)} (un mois après la réception du refus), sinon le bail est reconduit aux mêmes conditions. Des dates, pas un conseil juridique.`, donnees: { limite: r.limite } };
    },
  },
];
