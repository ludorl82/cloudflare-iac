/**
 * Résultats SANS JavaScript : le Worker fait le calcul côté serveur, avec les MÊMES modules purs
 * que la page (calculs.js), à partir des paramètres de l'adresse :
 *
 *   /taxes?montant=100&sens=ajouter      /impots?revenu=60000&province=QC
 *
 * Le résultat est écrit dans le HTML (texte clair + un bloc de données structurées JSON-LD),
 * pour les assistants et les robots qui lisent une page sans l'exécuter, et pour les personnes
 * dont le JavaScript est désactivé : le formulaire de chaque outil fonctionne en GET.
 *
 * Garanties : paramètres validés et bornés ; rien n'est gardé, aucun journal (pas de console,
 * pas de stockage) ; réponses avec paramètres en « no-store », « noindex » (balise et en-tête),
 * canonical vers la page de base. Avec JavaScript, la page calcule dans le navigateur comme
 * avant : le bloc du serveur est alors masqué et rien ne quitte l'appareil.
 *
 * Exclus VOLONTAIREMENT : /mot-de-passe (un mot de passe ne doit pas être tiré par un serveur),
 * /code-qr (le contenu peut être un mot de passe Wi-Fi : pas dans une adresse), /pige-de-noel
 * (un résultat secret ne doit pas voyager dans une adresse). (/imc : voir plus bas, il utilise imcModule de #64.)
 *
 * Concaténé après calculs.js et outils.js : voir workers-telepitpit.tf. Ajouter un outil :
 * une entrée dans SERVEUR, avec ses groupes (un groupe = un formulaire de la page).
 */

// ---------- Outils de lecture et de mise en forme ----------
const SRV_MAX_REQUETE = 6000; // caractères de la chaîne de requête
const SRV_NORM = (s) =>
  String(s)
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
const srvEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const srvEspaces = (s) => s.replace(/[  ]/g, " ");
// $ à partir de cents / de dollars ; nombres au format fr-CA
const srvM = (cents) => srvEspaces((cents / 100).toLocaleString("fr-CA", { style: "currency", currency: "CAD" }));
const srvD = (dollars) => srvM(Math.round(dollars * 100));
const srvN = (x, d) => srvEspaces(x.toLocaleString("fr-CA", { maximumFractionDigits: d === undefined ? 2 : d }));
const srvJour = (s) => srvEspaces(new Date(s + "T00:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }));
const srvP = (x, d) => srvN(x * 100, d === undefined ? 2 : d) + " %";

class SrvErreur extends Error {}
const srvRefus = (m) => new SrvErreur(m);

/** Lit une valeur selon sa définition. Rend { v } ou lève SrvErreur. */
function srvLire(p, brut) {
  const s = brut.trim();
  if (s.length > (p.type === "texte" ? p.max : 40)) throw srvRefus(`« ${p.nom} » est trop long.`);
  switch (p.type) {
    case "nombre":
    case "entier": {
      const x = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(s.replace(/[\s $]/g, "")) ? Number(s.replace(/[\s $]/g, "").replace(",", ".")) : NaN;
      if (!Number.isFinite(x)) throw srvRefus(`« ${p.nom} » doit être un nombre (par exemple 12,5).`);
      if (p.type === "entier" && !Number.isInteger(x)) throw srvRefus(`« ${p.nom} » doit être un nombre entier.`);
      if (x < p.min || x > p.max) throw srvRefus(`« ${p.nom} » doit être entre ${p.min} et ${p.max}.`);
      return x;
    }
    case "choix": {
      const k = SRV_NORM(s), tous = {};
      p.valeurs.forEach((v) => (tous[SRV_NORM(v)] = v));
      Object.entries(p.alias || {}).forEach(([a, v]) => (tous[SRV_NORM(a)] = v));
      if (!(k in tous)) throw srvRefus(`« ${p.nom} » doit valoir l'une de ces valeurs : ${Object.keys(p.alias || {}).concat(p.alias ? [] : p.valeurs).join(", ")}.`);
      return tous[k];
    }
    case "ouinon": {
      const k = s.toLowerCase();
      if (["oui", "1", "on", "true", "vrai", "yes"].includes(k)) return true;
      if (["non", "0", "off", "false", "faux", "no"].includes(k)) return false;
      throw srvRefus(`« ${p.nom} » doit valoir oui ou non.`);
    }
    case "date": {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
      const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      if (!m || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3] || +m[1] < 1900 || +m[1] > 2200)
        throw srvRefus(`« ${p.nom} » doit être une date AAAA-MM-JJ entre 1900 et 2200.`);
      return s;
    }
    case "heure": {
      const m = /^(\d{1,2}):(\d{2})$/.exec(s);
      if (!m || +m[1] > 23 || +m[2] > 59) throw srvRefus(`« ${p.nom} » doit être une heure HH:MM.`);
      return s;
    }
    case "texte":
      return brut; // sans trim : les espaces comptent
    default:
      throw new Error("type inconnu " + p.type);
  }
}

// ---------- Les outils ----------
const SRV_LIGNE = (etiquette, texte, valeur, unite) => ({ etiquette, texte, valeur, unite });

const SRV_PROVINCES = () => Object.keys(IMPOTS.provinces);
const SRV_FREQ_HYPO = { mensuelle: "12", deux_fois_par_mois: "24", aux_deux_semaines: "26", aux_deux_semaines_acceleree: "26a", hebdomadaire: "52", hebdomadaire_acceleree: "52a" };
const SRV_UNITES_VOLUME = ["tasse", "c. à soupe", "c. à thé", "ml", "l", "once liquide"];
const SRV_UNITES_POIDS = ["g", "kg", "oz", "lb"];
const SRV_UNITES_ING = ["tasse", "c. à soupe", "c. à thé", "ml"];
const SRV_JOURS = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];
const SRV_UNITES_PRIX = ["g", "kg", "lb", "oz", "ml", "l", "unite"];
const SRV_FAMILLE = { g: "poids", kg: "poids", lb: "poids", oz: "poids", ml: "volume", l: "volume", unite: "unité" };

const nb = (nom, doc, o) => Object.assign({ nom, type: "nombre", doc }, o);
const oui = (nom, doc, o) => Object.assign({ nom, type: "ouinon", doc, defaut: false }, o);
const ch = (nom, doc, valeurs, o) => Object.assign({ nom, type: "choix", doc, valeurs }, o);

// Fonctions utilitaires pour les groupes qui partagent les tables d'impôt
const srvImpots = () => taxlibModule(IMPOTS);

const SERVEUR = {
  "/imc": {
    groupes: [
      {
        id: "f",
        exemple: "systeme=metrique&poids_kg=70&taille_cm=170",
        noscriptCss: "#i[hidden]{display:block!important}",
        params: [
          ch("systeme", "metrique (kg et cm) ou imperial (lb, pieds et pouces).", ["metrique", "imperial"], { defaut: "metrique", noscript: "Système d'unités" }),
          nb("poids_kg", "Poids en kilogrammes (systeme=metrique).", { id: "kg", min: 2, max: 500 }),
          nb("taille_cm", "Taille en centimètres (systeme=metrique), de 50 à 260.", { id: "cm", min: 50, max: 260 }),
          nb("poids_lb", "Poids en livres (systeme=imperial).", { id: "lb", min: 4, max: 1100 }),
          nb("pieds", "Pieds de la taille (systeme=imperial), par exemple 5 pour 5 pi 7 po.", { id: "ft", type: "entier", min: 0, max: 9 }),
          nb("pouces", "Pouces de la taille en plus des pieds (systeme=imperial).", { id: "in", min: 0, max: 120, defaut: 0 }),
        ],
        calculer(v) {
          const imp = v.systeme === "imperial";
          if (imp ? v.poids_lb === undefined || v.pieds === undefined : v.poids_kg === undefined || v.taille_cm === undefined)
            throw srvRefus(imp ? "Il faut « poids_lb » et « pieds » (et « pouces »)." : "Il faut « poids_kg » et « taille_cm ».");
          const r = imcModule().calculer(imp ? { systeme: "imperial", poids: v.poids_lb, pieds: v.pieds, pouces: v.pouces } : { systeme: "metrique", poids: v.poids_kg, taille: v.taille_cm });
          if (!r.ok) throw srvRefus(r.erreur);
          const imc = Math.round(r.imc * 10) / 10;
          return {
            resume: `IMC ${srvN(imc, 1)} : ${r.categorie} (${r.plage}). Information générale, pas un avis médical.`,
            lignes: [SRV_LIGNE("IMC", srvN(imc, 1), imc), SRV_LIGNE("Catégorie", r.categorie), SRV_LIGNE("Plage de la catégorie", r.plage)],
            avertissement: IMC_AVERTISSEMENT,
          };
        },
      },
    ],
  },

  "/taxes": {
    groupes: [
      {
        id: "f",
        exemple: "montant=100&sens=ajouter",
        params: [
          nb("montant", "Montant en dollars : prix avant taxes si sens=ajouter, prix taxes comprises si sens=enlever.", { id: "amt", min: 0, max: 1e9, requis: true }),
          ch("sens", "ajouter : ajouter les taxes au montant ; enlever : retirer les taxes d'un prix taxes comprises.", ["ajouter", "enlever"], { defaut: "ajouter", noscript: "Opération" }),
          oui("tps", "Appliquer la TPS (5 %).", { id: "tps", defaut: true }),
          oui("tvq", "Appliquer la TVQ (9,975 %, calculée sur le prix sans la TPS).", { id: "tvq", defaut: true }),
        ],
        calculer(v) {
          const r = taxesModule().taxes(Math.round(v.montant * 100), v.sens === "ajouter" ? "add" : "rem", v.tps, v.tvq);
          return {
            resume: v.sens === "ajouter" ? `${srvM(r.prix)} avant taxes donnent ${srvM(r.total)} taxes comprises.` : `${srvM(r.total)} taxes comprises, c'est ${srvM(r.prix)} avant taxes.`,
            lignes: [SRV_LIGNE("Prix avant taxes", srvM(r.prix), r.prix / 100, "CAD"), SRV_LIGNE("TPS (5 %)", srvM(r.tps), r.tps / 100, "CAD"), SRV_LIGNE("TVQ (9,975 %)", srvM(r.tvq), r.tvq / 100, "CAD"), SRV_LIGNE("Total", srvM(r.total), r.total / 100, "CAD")],
          };
        },
      },
    ],
  },

  "/pourboire": {
    groupes: [
      {
        id: "f",
        exemple: "montant=80&pourcentage=15&personnes=2",
        params: [
          nb("montant", "Montant de l'addition en dollars.", { id: "amt", min: 0, max: 1e8, requis: true }),
          ch("saisi", "avant : le montant est avant les taxes ; total : taxes comprises.", ["avant", "total"], { id: "ent", defaut: "avant" }),
          ch("base", "Calculer le pourboire sur le montant avant taxes (avant) ou après taxes (apres).", ["avant", "apres"], { id: "bas", defaut: "avant" }),
          nb("pourcentage", "Pourcentage du pourboire, de 0 à 100.", { id: "pc", min: 0, max: 100, defaut: 15 }),
          nb("personnes", "Nombre de personnes qui partagent l'addition.", { id: "n", type: "entier", min: 1, max: 1000, defaut: 1 }),
        ],
        calculer(v) {
          const r = pourboireModule().tip(Math.round(v.montant * 100), v.saisi, v.base, v.pourcentage, v.personnes);
          const l = [SRV_LIGNE("Montant avant taxes", srvM(r.avant), r.avant / 100, "CAD"), SRV_LIGNE("TPS", srvM(r.tps), r.tps / 100, "CAD"), SRV_LIGNE("TVQ", srvM(r.tvq), r.tvq / 100, "CAD"), SRV_LIGNE("Total avec taxes", srvM(r.total), r.total / 100, "CAD"), SRV_LIGNE(`Pourboire (${srvN(v.pourcentage)} %)`, srvM(r.pourboire), r.pourboire / 100, "CAD"), SRV_LIGNE("Total avec pourboire", srvM(r.grand), r.grand / 100, "CAD")];
          if (v.personnes > 1) l.push(SRV_LIGNE(`Part de chacun (${v.personnes} personnes)`, srvM(r.part), r.part / 100, "CAD"), SRV_LIGNE("dont pourboire", srvM(r.partPourboire), r.partPourboire / 100, "CAD"));
          return { resume: `Pourboire de ${srvM(r.pourboire)} ; total ${srvM(r.grand)}${v.personnes > 1 ? `, soit ${srvM(r.part)} par personne` : ""}.`, lignes: l };
        },
      },
    ],
  },

  "/jours-ouvrables": {
    groupes: [
      {
        id: "f",
        exemple: "debut=2026-01-01&fin=2026-12-31",
        params: [
          { nom: "debut", type: "date", id: "d1", requis: true, doc: "Date de début, AAAA-MM-JJ." },
          { nom: "fin", type: "date", id: "d2", requis: true, doc: "Date de fin, AAAA-MM-JJ, pas avant le début (100 ans au plus)." },
          oui("compter_debut", "Compter la date de début.", { id: "i1", defaut: true }),
          oui("compter_fin", "Compter la date de fin.", { id: "i2", defaut: true }),
          ch("paques", "Congé de Pâques : vendredi (Vendredi saint) ou lundi (lundi de Pâques).", ["vendredi", "lundi"], { id: "pq", defaut: "vendredi" }),
        ],
        calculer(v) {
          if (Date.parse(v.fin) < Date.parse(v.debut) || Date.parse(v.fin) - Date.parse(v.debut) > 36525 * 86400000) throw srvRefus("« fin » doit être après « debut », 100 ans au plus.");
          const r = joursModule().count(v.debut, v.fin, v.compter_debut, v.compter_fin, v.paques);
          const fmt = (s) => srvEspaces(new Date(s + "T00:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" }));
          const l = [SRV_LIGNE("Jours ouvrables", String(r.jours), r.jours, "jours")];
          r.feries.forEach((f) => l.push(SRV_LIGNE("Jour férié enlevé", `${fmt(f[0])} : ${f[1]}`)));
          r.finDeSemaine.forEach((f) => l.push(SRV_LIGNE("Jour férié en fin de semaine (sans effet)", `${fmt(f[0])} : ${f[1]}`)));
          return { resume: `${r.jours} jour${r.jours > 1 ? "s" : ""} ouvrable${r.jours > 1 ? "s" : ""} du ${v.debut} au ${v.fin} (fins de semaine et jours fériés du Québec exclus).`, lignes: l };
        },
      },
    ],
  },

  "/hypotheque": {
    groupes: [
      {
        id: "f",
        exemple: "montant=300000&taux=5&amortissement=25&frequence=mensuelle",
        params: [
          nb("montant", "Montant du prêt hypothécaire en dollars.", { id: "p", min: 1, max: 1e9, requis: true }),
          nb("taux", "Taux d'intérêt annuel en %, de 0 à 30.", { id: "r", min: 0, max: 30, requis: true }),
          ch("type", "fixe : composé semestriellement (règle canadienne) ; var : composé mensuellement.", ["fixe", "var"], { id: "ty", defaut: "fixe" }),
          nb("amortissement", "Amortissement en années, de 1 à 40.", { id: "a", type: "entier", min: 1, max: 40, defaut: 25 }),
          ch("frequence", "Fréquence des paiements.", Object.values(SRV_FREQ_HYPO), { id: "fr", defaut: "12", alias: SRV_FREQ_HYPO }),
        ],
        calculer(v) {
          const x = hypothequeModule().pay(v.montant, v.taux, v.amortissement, v.frequence, v.type);
          return {
            resume: `Paiement estimé de ${srvD(x.paiement)} (${Object.keys(SRV_FREQ_HYPO).find((k) => SRV_FREQ_HYPO[k] === v.frequence).replace(/_/g, " ")}) pour ${srvD(v.montant)} à ${srvN(v.taux)} % sur ${v.amortissement} ans. Estimation, pas un conseil financier.`,
            lignes: [SRV_LIGNE("Paiement", srvD(x.paiement), Math.round(x.paiement * 100) / 100, "CAD"), SRV_LIGNE("Nombre de paiements", String(Math.ceil(x.periodes - 1e-9)), Math.ceil(x.periodes - 1e-9)), SRV_LIGNE("Amortissement réel (ans)", srvN(x.annees, 1), Math.round(x.annees * 10) / 10, "années"), SRV_LIGNE("Intérêts totaux", srvD(x.interets), Math.round(x.interets * 100) / 100, "CAD"), SRV_LIGNE("Total remboursé", srvD(x.total), Math.round(x.total * 100) / 100, "CAD")],
          };
        },
      },
    ],
  },

  "/impots": {
    groupes: [
      {
        id: "f",
        exemple: "revenu=60000&province=QC",
        params: [
          ch("province", "Province ou territoire de résidence au 31 décembre : code à deux lettres.", SRV_PROVINCES(), { id: "pv", requis: true }),
          nb("revenu", "Revenu imposable annuel en dollars.", { id: "inc", min: 0, max: 1e9, requis: true }),
          oui("regime", "Inclure la cotisation au RRQ (Québec) ou au RPC (ailleurs).", { id: "c1" }),
          oui("ae", "Inclure l'assurance-emploi.", { id: "c2" }),
          oui("rqap", "Inclure le RQAP (Québec seulement).", { id: "c3" }),
        ],
        calculer(v) {
          const K = srvImpots(), r = K.calc(v.province, v.revenu), co = K.cotis(v.province, v.revenu, { regime: v.regime, ae: v.ae, rqap: v.rqap });
          const qc = v.province === "QC", nom = IMPOTS.provinces[v.province].nom, l = [];
          l.push(SRV_LIGNE("Impôt fédéral" + (qc ? " (après abattement de 16,5 %)" : ""), srvD(r.federal), Math.round(r.federal * 100) / 100, "CAD"), SRV_LIGNE(`Impôt provincial (${nom})`, srvD(r.provincial), Math.round(r.provincial * 100) / 100, "CAD"), SRV_LIGNE("Impôt total", srvD(r.total), Math.round(r.total * 100) / 100, "CAD"), SRV_LIGNE("Taux moyen", srvP(r.moyen), Math.round(r.moyen * 10000) / 10000), SRV_LIGNE("Taux marginal", srvP(r.marginal), Math.round(r.marginal * 10000) / 10000));
          if (v.regime) l.push(SRV_LIGNE(qc ? "RRQ" : "RPC", srvD(co.regime), co.regime, "CAD"));
          if (v.ae) l.push(SRV_LIGNE("Assurance-emploi", srvD(co.ae), co.ae, "CAD"));
          if (v.rqap && qc) l.push(SRV_LIGNE("RQAP", srvD(co.rqap), co.rqap, "CAD"));
          if (co.somme > 0) l.push(SRV_LIGNE("Cotisations (total)", srvD(co.somme), Math.round(co.somme * 100) / 100, "CAD"));
          l.push(SRV_LIGNE("Revenu après impôt" + (co.somme > 0 ? " et cotisations" : ""), srvD(v.revenu - r.total - co.somme), Math.round((v.revenu - r.total - co.somme) * 100) / 100, "CAD"));
          return { resume: `Impôt ${IMPOTS.annee} estimé : ${srvD(r.total)} sur ${srvD(v.revenu)} (${nom}), taux moyen ${srvP(r.moyen)}, taux marginal ${srvP(r.marginal)}. Estimation simplifiée, sans crédits ni déductions, pas un conseil fiscal.`, lignes: l, avertissement: IMPOTS.provinces[v.province].avertissement };
        },
      },
    ],
  },

  "/salaire-net": {
    groupes: [
      {
        id: "f",
        exemple: "salaire=60000&province=QC",
        params: [
          ch("province", "Province ou territoire de résidence : code à deux lettres.", SRV_PROVINCES(), { id: "pv", requis: true }),
          nb("salaire", "Salaire brut en dollars, pour la période indiquée par « periode ».", { id: "sal", min: 0, max: 1e9, requis: true }),
          ch("periode", "Période du salaire brut : annee, mois, deux_semaines (par paie aux deux semaines) ou semaine.", ["1", "12", "26", "52"], { id: "per", defaut: "1", alias: { annee: "1", mois: "12", deux_semaines: "26", semaine: "52" } }),
          ch("frequence_paie", "Fréquence de paie : hebdomadaire, aux_deux_semaines, deux_fois_par_mois ou mensuelle.", ["52", "26", "24", "12"], { id: "fq", defaut: "26", alias: { hebdomadaire: "52", aux_deux_semaines: "26", deux_fois_par_mois: "24", mensuelle: "12" } }),
          oui("regime", "Inclure le RRQ (Québec) ou le RPC.", { id: "c1", defaut: true }),
          oui("ae", "Inclure l'assurance-emploi.", { id: "c2", defaut: true }),
          oui("rqap", "Inclure le RQAP (Québec seulement).", { id: "c3", defaut: true }),
        ],
        calculer(v) {
          const K = srvImpots(), n = +v.frequence_paie, x = v.salaire * +v.periode;
          if (x > 1e9) throw srvRefus("Le salaire annuel dépasse la limite.");
          const r = K.calc(v.province, x), co = K.cotis(v.province, x, { regime: v.regime, ae: v.ae, rqap: v.rqap }), qc = v.province === "QC", net = x - r.total - co.somme;
          const par = (a) => srvD(a / n), an = (a) => srvD(a), pl = (e, a, u) => SRV_LIGNE(e, `${par(a)} par paie ; ${an(a)} par année`, Math.round((a / n) * 100) / 100, u);
          const l = [pl("Salaire brut", x, "CAD/paie"), pl("Impôt fédéral" + (qc ? " (après abattement)" : ""), -r.federal, "CAD/paie"), pl("Impôt provincial", -r.provincial, "CAD/paie")];
          if (v.regime) l.push(pl(qc ? "RRQ" : "RPC", -co.regime, "CAD/paie"));
          if (v.ae) l.push(pl("Assurance-emploi", -co.ae, "CAD/paie"));
          if (v.rqap && qc) l.push(pl("RQAP", -co.rqap, "CAD/paie"));
          l.push(pl("Salaire net", net, "CAD/paie"));
          return { resume: `Salaire net estimé : ${par(net)} par paie (${n} paies par année), ${an(net)} par année sur ${an(x)} brut. Estimation simplifiée, pas un conseil fiscal.`, lignes: l, avertissement: IMPOTS.provinces[v.province].avertissement };
        },
      },
    ],
  },

  "/reer": {
    groupes: [
      {
        id: "f",
        exemple: "revenu=100000&cotisation=10000&province=ON",
        params: [
          ch("province", "Province ou territoire de résidence : code à deux lettres.", SRV_PROVINCES(), { id: "pv", requis: true }),
          nb("revenu", "Revenu imposable annuel avant la cotisation, en dollars.", { id: "inc", min: 0, max: 1e9, requis: true }),
          nb("cotisation", "Cotisation au REER en dollars (limitée au revenu).", { id: "ct", min: 0, max: 1e9, requis: true }),
        ],
        calculer(v) {
          const r = reerModule(IMPOTS).reer(v.province, v.revenu, v.cotisation);
          return {
            resume: `Cotiser ${srvD(r.cotisation)} à un REER économise environ ${srvD(r.economie)} d'impôt (${srvP(r.taux, 1)} de la cotisation). Estimation simplifiée, pas un conseil fiscal.`,
            lignes: [SRV_LIGNE("Impôt estimé sans cotisation", srvD(r.avant), Math.round(r.avant * 100) / 100, "CAD"), SRV_LIGNE("Impôt estimé avec cotisation", srvD(r.apres), Math.round(r.apres * 100) / 100, "CAD"), SRV_LIGNE("Économie d'impôt", srvD(r.economie), Math.round(r.economie * 100) / 100, "CAD"), SRV_LIGNE("Coût réel de la cotisation", srvD(r.cotisation - r.economie), Math.round((r.cotisation - r.economie) * 100) / 100, "CAD"), SRV_LIGNE("Taux marginal actuel", srvP(r.marginal), Math.round(r.marginal * 10000) / 10000)],
            avertissement: IMPOTS.provinces[v.province].avertissement,
          };
        },
      },
    ],
  },

  "/electricite": {
    groupes: [
      {
        id: "f",
        exemple: "puissance=1500&heures=3",
        params: [
          nb("puissance", "Puissance de l'appareil en watts.", { id: "w", min: 0, max: 1e6, requis: true }),
          nb("heures", "Heures d'utilisation par jour, de 0 à 24.", { id: "h", min: 0, max: 24, requis: true }),
          nb("appareils", "Nombre d'appareils identiques.", { id: "n", type: "entier", min: 1, max: 10000, defaut: 1 }),
          ch("tranche", "Prix du kWh : 1 (première tranche, jusqu'à 40 kWh par jour) ou 2 (au-delà).", [String(TARIF_D.tranche1), String(TARIF_D.tranche2)], { id: "tr", defaut: String(TARIF_D.tranche1), alias: { "1": String(TARIF_D.tranche1), "2": String(TARIF_D.tranche2) } }),
          oui("taxes", "Ajouter la TPS et la TVQ.", { id: "tx" }),
        ],
        calculer(v) {
          const r = electriciteModule(TARIF_D).cout(v.puissance, v.heures, v.appareils, +v.tranche, v.taxes);
          return {
            resume: `Environ ${srvD(r.an)} par année (${srvN(r.kwhJour, 3)} kWh par jour) au tarif D d'Hydro-Québec en vigueur le ${srvJour(TARIF_D.entreEnVigueur)}.`,
            lignes: [SRV_LIGNE("Énergie par jour", `${srvN(r.kwhJour, 3)} kWh`, r.kwhJour, "kWh"), SRV_LIGNE("Par jour", srvD(r.jour), Math.round(r.jour * 100) / 100, "CAD"), SRV_LIGNE("Par mois (moyenne)", srvD(r.mois), Math.round(r.mois * 100) / 100, "CAD"), SRV_LIGNE("Par année", srvD(r.an), Math.round(r.an * 100) / 100, "CAD"), SRV_LIGNE("Énergie par année", `${srvN(r.kwhJour * 365, 0)} kWh`, Math.round(r.kwhJour * 365), "kWh")],
          };
        },
      },
    ],
  },

  "/trajet": {
    groupes: [
      {
        id: "f",
        exemple: "distance=250&consommation=8.5&prix_litre=1.75&personnes=4",
        params: [
          nb("distance", "Distance en kilomètres (un sens).", { id: "d", min: 0, max: 1e5, requis: true }),
          oui("aller_retour", "Aller-retour : double la distance.", { id: "ar" }),
          nb("consommation", "Consommation en L/100 km.", { id: "c", min: 0.1, max: 100, requis: true }),
          nb("prix_litre", "Prix de l'essence en $/L.", { id: "p", min: 0, max: 20, requis: true }),
          nb("autres_frais", "Autres frais (usure, pneus) en cents par km.", { id: "u", min: 0, max: 1000, defaut: 0 }),
          nb("personnes", "Personnes dans l'auto, conducteur compris.", { id: "n", type: "entier", min: 1, max: 100, defaut: 1 }),
        ],
        calculer(v) {
          const r = trajetModule().trajet(v.distance, v.aller_retour, v.consommation, v.prix_litre, v.autres_frais, v.personnes), c = (x) => Math.round(x * 100) / 100;
          return {
            resume: `${srvD(r.total)} pour ${srvN(r.km, 1)} km${v.personnes > 1 ? `, soit ${srvD(r.part)} par personne (${v.personnes} personnes)` : ""}.`,
            lignes: [SRV_LIGNE("Distance", `${srvN(r.km, 1)} km`, r.km, "km"), SRV_LIGNE("Essence", `${srvN(r.litres, 1)} L`, c(r.litres), "L"), SRV_LIGNE("Coût de l'essence", srvD(r.essence), c(r.essence), "CAD"), SRV_LIGNE("Autres frais", srvD(r.autres), c(r.autres), "CAD"), SRV_LIGNE("Total", srvD(r.total), c(r.total), "CAD"), SRV_LIGNE("Part de chacun", srvD(r.part), c(r.part), "CAD"), SRV_LIGNE("Coût par km", `${srvN(r.parKm * 100, 1)} ¢`, c(r.parKm * 100), "cents/km")],
          };
        },
      },
    ],
  },

  "/peinture": {
    groupes: [
      {
        id: "f",
        exemple: "longueur=4.5&largeur=3.5&hauteur=2.4&portes=1&fenetres=1&couches=2",
        params: [
          ch("unites", "Unités des dimensions : m (mètres) ou pi (pieds).", ["m", "pi"], { id: "un", defaut: "m" }),
          nb("longueur", "Longueur de la pièce (dans les unités choisies).", { id: "lo", min: 0.01, max: 100, requis: true }),
          nb("largeur", "Largeur de la pièce.", { id: "la", min: 0.01, max: 100, requis: true }),
          nb("hauteur", "Hauteur des murs.", { id: "ha", min: 0.01, max: 20, requis: true }),
          nb("portes", "Nombre de portes.", { id: "po", type: "entier", min: 0, max: 100, defaut: 1 }),
          nb("fenetres", "Nombre de fenêtres.", { id: "fe", type: "entier", min: 0, max: 100, defaut: 1 }),
          nb("surface_porte", "Surface d'une porte en m².", { id: "ap", min: 0, max: 100, defaut: 1.85 }),
          nb("surface_fenetre", "Surface d'une fenêtre en m².", { id: "af", min: 0, max: 100, defaut: 1.5 }),
          oui("plafond", "Peindre aussi le plafond.", { id: "pl" }),
          nb("couches", "Nombre de couches, de 1 à 10.", { id: "co", type: "entier", min: 1, max: 10, defaut: 2 }),
          nb("rendement", "Rendement de la peinture en m² par litre (sur l'étiquette).", { id: "re", min: 0.1, max: 100, defaut: 10 }),
        ],
        calculer(v) {
          const f = v.unites === "pi" ? 0.3048 : 1, r = peintureModule().peinture(v.longueur * f, v.largeur * f, v.hauteur * f, v.portes, v.fenetres, v.surface_porte, v.surface_fenetre, v.plafond, v.couches, v.rendement), c = (x, d) => Math.round(x * d) / d;
          return {
            resume: `Environ ${srvN(Math.ceil(r.litres * 10) / 10, 1)} L de peinture (${srvN(Math.ceil(r.gallons * 10) / 10, 1)} gallons canadiens), ${v.couches} couche${v.couches > 1 ? "s" : ""}, sur ${srvN(r.surface, 1)} m² par couche ; avec 10 % de marge : ${srvN(Math.ceil(r.litres * 1.1 * 10) / 10, 1)} L.`,
            lignes: [SRV_LIGNE("Murs bruts", `${srvN(r.brut, 1)} m²`, c(r.brut, 100), "m²"), SRV_LIGNE("Portes et fenêtres", `${srvN(r.ouvertures, 1)} m²`, c(r.ouvertures, 100), "m²"), SRV_LIGNE("Murs à peindre", `${srvN(r.murs, 1)} m²`, c(r.murs, 100), "m²"), SRV_LIGNE("Plafond", `${srvN(r.plafond, 1)} m²`, c(r.plafond, 100), "m²"), SRV_LIGNE("Surface par couche", `${srvN(r.surface, 1)} m²`, c(r.surface, 100), "m²"), SRV_LIGNE("Peinture nécessaire", `${srvN(Math.ceil(r.litres * 10) / 10, 1)} L`, Math.ceil(r.litres * 10) / 10, "L")],
          };
        },
      },
    ],
  },

  "/taux-horaire": {
    groupes: [
      {
        id: "f",
        exemple: "montant=28.50&sens=horaire_vers_annuel&heures=40&semaines=52",
        params: [
          ch("sens", "horaire_vers_annuel : le montant est un taux horaire ; annuel_vers_horaire : le montant est un salaire annuel.", ["horaire_vers_annuel", "annuel_vers_horaire"], { defaut: "horaire_vers_annuel", noscript: "Sens du calcul" }),
          nb("montant", "Taux horaire brut ($/h) ou salaire annuel brut ($), selon « sens ».", { id: "v", min: 0, max: 1e9, requis: true }),
          nb("heures", "Heures par semaine, de 1 à 168.", { id: "h", min: 0.01, max: 168, defaut: 40 }),
          nb("semaines", "Semaines payées par année, de 1 à 52.", { id: "s", min: 0.01, max: 52, defaut: 52 }),
        ],
        calculer(v) {
          const K = tauxHoraireModule(), an = v.sens === "horaire_vers_annuel" ? K.annuel(v.montant, v.heures, v.semaines) : v.montant, tx = v.sens === "horaire_vers_annuel" ? v.montant : K.horaire(v.montant, v.heures, v.semaines), c = (x) => Math.round(x * 100) / 100;
          return {
            resume: v.sens === "horaire_vers_annuel" ? `${srvD(tx)} l'heure, c'est ${srvD(an)} par année brut (${srvN(v.heures)} h par semaine, ${srvN(v.semaines)} semaines payées).` : `${srvD(an)} par année brut, c'est ${srvD(tx)} l'heure (${srvN(v.heures)} h par semaine, ${srvN(v.semaines)} semaines payées).`,
            lignes: [SRV_LIGNE("Taux horaire", srvD(tx), c(tx), "CAD/h"), SRV_LIGNE("Par semaine", srvD(tx * v.heures), c(tx * v.heures), "CAD"), SRV_LIGNE("Aux deux semaines", srvD(tx * v.heures * 2), c(tx * v.heures * 2), "CAD"), SRV_LIGNE("Deux fois par mois (24 paies)", srvD(an / 24), c(an / 24), "CAD"), SRV_LIGNE("Par mois (moyenne)", srvD(an / 12), c(an / 12), "CAD"), SRV_LIGNE("Par année", srvD(an), c(an), "CAD")],
          };
        },
      },
    ],
  },

  "/pret-auto": {
    groupes: [
      {
        id: "f",
        exemple: "prix=30000&taux=6&duree_mois=60",
        params: [
          nb("prix", "Prix du véhicule en dollars.", { id: "pr", min: 1, max: 1e8, requis: true }),
          nb("acompte", "Acompte en dollars.", { id: "ac", min: 0, max: 1e9, defaut: 0 }),
          nb("valeur_echange", "Valeur d'échange en dollars (pas plus que le prix).", { id: "ve", min: 0, max: 1e8, defaut: 0 }),
          oui("taxes", "Ajouter la TPS et la TVQ (sur le prix moins la valeur d'échange).", { id: "tx" }),
          nb("taux", "Taux annuel en %, de 0 à 40.", { id: "ta", min: 0, max: 40, requis: true }),
          nb("duree_mois", "Durée en mois, de 1 à 120.", { id: "du", type: "entier", min: 1, max: 120, defaut: 72 }),
          ch("frequence", "Fréquence des paiements : mensuelle, aux_deux_semaines ou hebdomadaire.", ["12", "26", "52"], { id: "fr", defaut: "12", alias: { mensuelle: "12", aux_deux_semaines: "26", hebdomadaire: "52" } }),
        ],
        calculer(v) {
          if (v.valeur_echange > v.prix) throw srvRefus("« valeur_echange » ne peut pas dépasser « prix ».");
          const r = pretAutoModule().pret(v.prix, v.acompte, v.valeur_echange, v.taux, v.duree_mois, +v.frequence, v.taxes), c = (x) => Math.round(x * 100) / 100;
          if (r.finance === 0) return { resume: "Rien à financer : l'acompte couvre l'achat.", lignes: [SRV_LIGNE("Montant financé", srvD(0), 0, "CAD")] };
          return {
            resume: `Paiement estimé de ${srvD(r.paiement)} (${r.paiements} paiements) pour ${srvD(r.finance)} financés à ${srvN(v.taux)} %. Estimation, pas un conseil financier.`,
            lignes: [SRV_LIGNE("Paiement", srvD(r.paiement), c(r.paiement), "CAD"), SRV_LIGNE("Nombre de paiements", String(r.paiements), r.paiements), SRV_LIGNE("Montant financé", srvD(r.finance), c(r.finance), "CAD"), SRV_LIGNE("Taxes ajoutées", srvD(r.taxes), c(r.taxes), "CAD"), SRV_LIGNE("Intérêts totaux", srvD(r.interets), c(r.interets), "CAD"), SRV_LIGNE("Total des paiements", srvD(r.total), c(r.total), "CAD"), SRV_LIGNE("Coût total du véhicule (acompte et échange compris)", srvD(r.coutTotal), c(r.coutTotal), "CAD")],
          };
        },
      },
    ],
  },

  "/prix-unitaire": {
    groupes: [
      {
        id: "f",
        exemple: "p1=3.99&q1=500&u1=g&p2=10.49&q2=1.5&u2=kg",
        params: [1, 2, 3, 4, 5, 6].flatMap((i) => [
          nb("p" + i, `Prix du format ${i} en dollars.` + (i <= 2 ? " Au moins deux formats." : ""), { id: "p" + i, min: 0, max: 1e7 }),
          nb("q" + i, `Quantité du format ${i}.`, { id: "q" + i, min: 0.0001, max: 1e9 }),
          ch("u" + i, `Unité du format ${i} : ${SRV_UNITES_PRIX.join(", ")} (même famille pour tous : poids, volume ou unité).`, SRV_UNITES_PRIX, { id: "u" + i, defaut: i === 1 ? "g" : undefined }),
        ]),
        calculer(v) {
          const rows = [];
          for (let i = 1; i <= 6; i++) if (v["p" + i] !== undefined && v["q" + i] !== undefined) rows.push({ nom: "Format " + i, prix: v["p" + i], qte: v["q" + i], unite: v["u" + i] || rows[0]?.unite || "g" });
          if (rows.length < 2) throw srvRefus("Il faut le prix et la quantité d'au moins deux formats (p1, q1, p2, q2).");
          const fam = new Set(rows.map((x) => SRV_FAMILLE[x.unite]));
          if (fam.size > 1) throw srvRefus("Les unités doivent être de la même famille (poids, volume ou unité).");
          const f = [...fam][0], r = prixUnitaireModule().comparer(rows);
          if (!r || r.lignes.length < 2) throw srvRefus("Il faut au moins deux formats valides.");
          const best = r.lignes.find((x) => x.i === r.meilleur), k = f === "poids" ? [["$ / 100 g", 100], ["$ / kg", 1000]] : f === "volume" ? [["$ / 100 ml", 100], ["$ / L", 1000]] : [["$ / unité", 1], ["$ / 10 unités", 10]];
          const l = r.lignes.map((x) => SRV_LIGNE(x.nom + (x.i === r.meilleur ? " (meilleur)" : ""), `${k[0][0]} : ${srvEspaces((x.base * k[0][1]).toLocaleString("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 4 }))} ; ${k[1][0]} : ${srvEspaces((x.base * k[1][1]).toLocaleString("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 4 }))}`, Math.round(x.base * k[1][1] * 10000) / 10000, k[1][0]));
          return { resume: r.egalite ? "Au moins deux formats ont le même prix unitaire." : `${best.nom} est le moins cher.`, lignes: l };
        },
      },
    ],
  },

  "/feuille-de-temps": {
    groupes: [
      {
        id: "f",
        exemple: "lun_debut=09:00&lun_fin=17:00&lun_pause=30&mar_debut=09:00&mar_fin=17:00&mar_pause=30",
        params: SRV_JOURS.flatMap(([j, nom]) => [
          { nom: j + "_debut", type: "heure", id: j + "-d", doc: `${nom} : heure de début, HH:MM.` },
          { nom: j + "_fin", type: "heure", id: j + "-f", doc: `${nom} : heure de fin, HH:MM (après minuit si avant le début).` },
          nb(j + "_pause", `${nom} : pause en minutes.`, { id: j + "-p", type: "entier", min: 0, max: 1440, defaut: 0 }),
        ]).concat([nb("seuil_heures_sup", "Seuil des heures supplémentaires, en heures par semaine.", { id: "ot", min: 0, max: 168, defaut: 40 }), nb("taux_horaire", "Taux horaire en dollars (facultatif) : gain brut au taux simple.", { id: "tx", min: 0, max: 1e5 })]),
        calculer(v) {
          const K = feuilleDeTempsModule(), jours = SRV_JOURS.map(([j]) => ({ d: v[j + "_debut"] || "", f: v[j + "_fin"] || "", p: v[j + "_pause"] || 0 }));
          if (jours.some((j) => (j.d || j.f) && K.duree(j.d, j.f, j.p) === null)) throw srvRefus("Chaque jour travaillé veut un début ET une fin, et une pause plus courte que la durée.");
          const r = K.semaine(jours, v.seuil_heures_sup, v.taux_horaire || 0), dec = (m) => srvEspaces(K.dec(m).toLocaleString("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
          const l = SRV_JOURS.map(([, nom], i) => (r.details[i] === null ? null : SRV_LIGNE(nom, `${K.hm(r.details[i])} (${dec(r.details[i])} h)`, K.dec(r.details[i]), "h"))).filter(Boolean);
          l.push(SRV_LIGNE("Total de la semaine", `${K.hm(r.minutes)} (${dec(r.minutes)} h)`, K.dec(r.minutes), "h"), SRV_LIGNE("Heures régulières", `${K.hm(r.reg)} (${dec(r.reg)} h)`, K.dec(r.reg), "h"), SRV_LIGNE(`Heures au-delà de ${srvN(v.seuil_heures_sup)} h`, `${K.hm(r.supMinutes)} (${dec(r.supMinutes)} h)`, K.dec(r.supMinutes), "h"));
          if (r.brut !== null) l.push(SRV_LIGNE("Gain brut au taux simple", srvD(r.brut), Math.round(r.brut * 100) / 100, "CAD"));
          return { resume: `Total de la semaine : ${K.hm(r.minutes)}, soit ${dec(r.minutes)} heures en décimal.`, lignes: l };
        },
      },
    ],
  },

  "/compteur-de-mots": {
    groupes: [
      {
        id: "f",
        exemple: "texte=Bonjour%20tout%20le%20monde.",
        params: [{ nom: "texte", type: "texte", id: "tx", max: 3000, requis: true, doc: "Le texte à compter (3 000 caractères au plus par adresse ; au-delà, utilisez la page avec JavaScript)." }],
        calculer(v) {
          const K = compteurDeMotsModule(), r = K.stats(v.texte);
          return {
            resume: `${r.mots} mot${r.mots > 1 ? "s" : ""}, ${r.car} caractère${r.car > 1 ? "s" : ""} (${r.sansEsp} sans les espaces), ${r.phrases} phrase${r.phrases > 1 ? "s" : ""}, ${r.paragraphes} paragraphe${r.paragraphes > 1 ? "s" : ""}.`,
            lignes: [SRV_LIGNE("Mots", String(r.mots), r.mots), SRV_LIGNE("Caractères (espaces compris)", String(r.car), r.car), SRV_LIGNE("Caractères (sans espaces)", String(r.sansEsp), r.sansEsp), SRV_LIGNE("Phrases", String(r.phrases), r.phrases), SRV_LIGNE("Paragraphes", String(r.paragraphes), r.paragraphes), SRV_LIGNE("Lignes", String(r.lignes), r.lignes), SRV_LIGNE("Temps de lecture", K.duree(r.lecture)), SRV_LIGNE("Temps de parole", K.duree(r.parole))],
          };
        },
      },
    ],
  },

  "/cuisine": {
    groupes: [
      {
        id: "f-volume",
        exemple: "quantite=1&unite=tasse&systeme=ca",
        params: [
          nb("quantite", "Quantité de volume à convertir.", { id: "vq", min: 0, max: 1e9, requis: true }),
          ch("unite", "Unité de départ : tasse, c_a_soupe, c_a_the, ml, l ou once_liquide.", SRV_UNITES_VOLUME, { id: "vu", defaut: "tasse" }),
          ch("systeme", "Tasse et cuillères : ca (tasse de 250 ml) ou us (tasse américaine de 236,6 ml).", ["ca", "us"], { id: "sys", defaut: "ca", passif: true }),
        ],
        calculer(v) {
          const K = cuisineModule(), ml = K.vol(v.quantite, v.unite, v.systeme);
          return { resume: `${srvN(v.quantite)} ${v.unite} = ${srvN(ml, 1)} ml (système ${v.systeme === "ca" ? "canadien" : "américain"}).`, lignes: SRV_UNITES_VOLUME.map((u) => SRV_LIGNE(u === "l" ? "litres" : u, srvN(K.tovol(ml, u, v.systeme), 3), Math.round(K.tovol(ml, u, v.systeme) * 1e6) / 1e6, u === "l" ? "L" : u)) };
        },
      },
      {
        id: "f-poids",
        exemple: "quantite_poids=100&unite_poids=g",
        params: [
          nb("quantite_poids", "Quantité de poids à convertir.", { id: "wq", min: 0, max: 1e9, requis: true }),
          ch("unite_poids", "Unité de départ : g, kg, oz ou lb.", SRV_UNITES_POIDS, { id: "wu", defaut: "g" }),
        ],
        calculer(v) {
          const g = cuisineModule().poids(v.quantite_poids, v.unite_poids), W = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
          return { resume: `${srvN(v.quantite_poids)} ${v.unite_poids} = ${srvN(g, 1)} g.`, lignes: SRV_UNITES_POIDS.map((u) => SRV_LIGNE(u, srvN(g / W[u], 3), Math.round((g / W[u]) * 1e6) / 1e6, u)) };
        },
      },
      {
        id: "f-temp",
        exemple: "celsius=180",
        params: [
          nb("celsius", "Température en °C (prioritaire si les deux sont donnés).", { id: "tc", min: -300, max: 10000 }),
          nb("fahrenheit", "Température en °F.", { id: "tf", min: -500, max: 20000 }),
        ],
        calculer(v) {
          const K = cuisineModule();
          if (v.celsius === undefined && v.fahrenheit === undefined) throw srvRefus("Donnez « celsius » ou « fahrenheit ».");
          const c = v.celsius !== undefined ? v.celsius : K.f2c(v.fahrenheit), f = v.celsius !== undefined ? K.c2f(v.celsius) : v.fahrenheit;
          return { resume: `${srvN(c, 1)} °C = ${srvN(f, 1)} °F.`, lignes: [SRV_LIGNE("Degrés Celsius", `${srvN(c, 1)} °C`, Math.round(c * 100) / 100, "°C"), SRV_LIGNE("Degrés Fahrenheit", `${srvN(f, 1)} °F`, Math.round(f * 100) / 100, "°F")] };
        },
      },
      {
        id: "f-ing",
        exemple: "ingredient=farine_tout_usage&quantite_ingredient=1&unite_ingredient=tasse",
        params: [
          ch("ingredient", "Ingrédient : " + cuisineModule().ING.map((x) => SRV_NORM(x[0])).join(", ") + ".", cuisineModule().ING.map((_, i) => String(i)), { id: "ing", defaut: "0", alias: Object.fromEntries(cuisineModule().ING.map((x, i) => [SRV_NORM(x[0]), String(i)])) }),
          nb("quantite_ingredient", "Quantité à convertir en grammes (volume).", { id: "iq", min: 0, max: 1e9 }),
          ch("unite_ingredient", "Unité du volume : tasse, c_a_soupe, c_a_the ou ml.", SRV_UNITES_ING, { id: "iu", defaut: "tasse" }),
          nb("grammes", "OU un poids en grammes à convertir en tasses.", { id: "ig", min: 0, max: 1e9 }),
          ch("systeme", "Tasse et cuillères : ca (250 ml) ou us (236,6 ml).", ["ca", "us"], { defaut: "ca", noscript: "Tasse et cuillères", passif: true }),
        ],
        calculer(v) {
          const K = cuisineModule(), i = +v.ingredient, nom = K.ING[i][0].toLowerCase(), l = [];
          if (v.quantite_ingredient === undefined && v.grammes === undefined) throw srvRefus("Donnez « quantite_ingredient » ou « grammes ».");
          let resume = "";
          if (v.quantite_ingredient !== undefined) { const g = K.cupToG(i, v.quantite_ingredient, v.unite_ingredient, v.systeme); resume = `${srvN(v.quantite_ingredient)} ${v.unite_ingredient} de ${nom} ≈ ${srvN(g, 1)} g.`; l.push(SRV_LIGNE("Poids estimé", `${srvN(g, 1)} g`, Math.round(g * 10) / 10, "g")); }
          if (v.grammes !== undefined) { const t = K.gToCup(i, v.grammes, v.systeme); resume += (resume ? " " : "") + `${srvN(v.grammes)} g de ${nom} ≈ ${srvN(t, 2)} tasse${t >= 2 ? "s" : ""} (${v.systeme === "ca" ? "250 ml" : "236,6 ml"}).`; l.push(SRV_LIGNE("Volume estimé", `${srvN(t, 2)} tasses`, Math.round(t * 100) / 100, "tasse")); }
          return { resume: resume + " Valeurs de référence, à ± 5 à 10 % selon le produit.", lignes: l };
        },
      },
    ],
  },

  "/conversions": {
    groupes: [
      {
        id: "f-pi",
        exemple: "pieds=5&pouces=7",
        params: [
          nb("pieds", "Pieds de la taille.", { id: "ft", type: "entier", min: 0, max: 9, requis: true }),
          nb("pouces", "Pouces de la taille en plus des pieds.", { id: "in", min: 0, max: 120, defaut: 0 }),
        ],
        calculer(v) {
          const cm = conversionsModule().pieds(v.pieds, v.pouces);
          return { resume: `${v.pieds} pi ${srvN(v.pouces, 1)} po = ${srvN(cm, 1)} cm.`, lignes: [SRV_LIGNE("Centimètres", `${srvN(cm, 1)} cm`, Math.round(cm * 10) / 10, "cm")] };
        },
      },
      {
        id: "f-cm",
        exemple: "centimetres=170.2",
        params: [nb("centimetres", "Taille en centimètres.", { id: "cm", min: 1, max: 400, requis: true })],
        calculer(v) {
          const r = conversionsModule().cmEnPieds(v.centimetres);
          return { resume: `${srvN(v.centimetres, 1)} cm = ${r.pieds} pi ${srvN(r.pouces, 1)} po.`, lignes: [SRV_LIGNE("Pieds", String(r.pieds), r.pieds, "pi"), SRV_LIGNE("Pouces", srvN(r.pouces, 1), Math.round(r.pouces * 10) / 10, "po")] };
        },
      },
      {
        id: "f-conv",
        exemple: "quantite=150&unite=lb",
        params: [
          nb("quantite", "Quantité à convertir.", { id: "q", min: -1e12, max: 1e12, requis: true }),
          ch("unite", "Unité de départ (le type de mesure s'en déduit) : " + conversionsUnites().map((x) => SRV_NORM(x[1])).join(", ") + ".", conversionsUnites().map((x) => x[1]), { id: "u", requis: true, alias: Object.fromEntries(conversionsUnites().map((x) => [SRV_NORM(x[1]), x[1]])) }),
        ],
        calculer(v) {
          const K = conversionsModule(), cat = conversionsUnites().find((x) => x[1] === v.unite)[0], fx = (x) => srvN(x, Math.abs(x) >= 1000 ? 1 : Math.abs(x) >= 100 ? 2 : Math.abs(x) >= 1 ? 3 : 5);
          let r;
          if (cat === "Température") r = K.temp(v.quantite, v.unite);
          else if (cat === "Consommation d'essence") {
            if (!(v.quantite > 0)) throw srvRefus("« quantite » doit être plus grande que 0 pour une consommation.");
            const l = v.unite === "L/100 km" ? v.quantite : v.unite === "mi/gal US" ? K.l100(v.quantite) : K.l100(v.quantite * 1.2009499255);
            r = { "L/100 km": l, "mi/gal US": K.mpgUS(l), "mi/gal imp.": K.mpgUS(l) * 1.2009499255 };
          } else r = K.conv(cat, v.quantite, v.unite);
          return { resume: `${srvN(v.quantite, 4)} ${v.unite} (${cat.toLowerCase()}) : ` + Object.keys(r).filter((k) => k !== v.unite).slice(0, 4).map((k) => `${fx(r[k])} ${k}`).join(", ") + ".", lignes: Object.keys(r).map((k) => SRV_LIGNE(k, fx(r[k]), Math.round(r[k] * 1e8) / 1e8, k)) };
        },
      },
    ],
  },

  "/pourcentage": {
    groupes: [
      {
        id: "f-de",
        exemple: "pourcentage=15&de=80",
        params: [nb("pourcentage", "Le pourcentage.", { id: "a1", min: -1e9, max: 1e9, requis: true }), nb("de", "Le nombre dont on veut le pourcentage.", { id: "b1", min: -1e12, max: 1e12, requis: true })],
        calculer(v) { const x = pourcentageModule().de(v.pourcentage, v.de); return { resume: `${srvN(v.pourcentage, 4)} % de ${srvN(v.de, 4)} = ${srvN(x, 4)}.`, lignes: [SRV_LIGNE("Résultat", srvN(x, 4), Math.round(x * 1e6) / 1e6)] }; },
      },
      {
        id: "f-variation",
        exemple: "depart=80&arrivee=100",
        params: [nb("depart", "Valeur de départ.", { id: "a2", min: -1e12, max: 1e12, requis: true }), nb("arrivee", "Valeur d'arrivée.", { id: "b2", min: -1e12, max: 1e12, requis: true })],
        calculer(v) {
          const x = pourcentageModule().variation(v.depart, v.arrivee);
          if (x === null) throw srvRefus("La valeur de départ ne peut pas être 0.");
          return { resume: `De ${srvN(v.depart, 4)} à ${srvN(v.arrivee, 4)} : ${x > 0 ? "hausse" : x < 0 ? "baisse" : "aucun changement"} de ${srvN(Math.abs(x), 2)} %.`, lignes: [SRV_LIGNE("Variation", `${x > 0 ? "+" : ""}${srvN(x, 2)} %`, Math.round(x * 1e4) / 1e4, "%"), SRV_LIGNE("Écart", srvN(v.arrivee - v.depart, 4), Math.round((v.arrivee - v.depart) * 1e6) / 1e6)] };
        },
      },
      {
        id: "f-part",
        exemple: "valeur=20&total=80",
        params: [nb("valeur", "La valeur.", { id: "a3", min: -1e12, max: 1e12, requis: true }), nb("total", "Le total.", { id: "b3", min: -1e12, max: 1e12, requis: true })],
        calculer(v) {
          const x = pourcentageModule().part(v.valeur, v.total);
          if (x === null) throw srvRefus("Le total ne peut pas être 0.");
          return { resume: `${srvN(v.valeur, 4)} représente ${srvN(x, 2)} % de ${srvN(v.total, 4)}.`, lignes: [SRV_LIGNE("Pourcentage", `${srvN(x, 2)} %`, Math.round(x * 1e4) / 1e4, "%")] };
        },
      },
      {
        id: "f-rabais",
        exemple: "prix=100&rabais=30&rabais2=20&taxes=oui",
        params: [
          nb("prix", "Prix de départ en dollars.", { id: "a4", min: 0, max: 1e9, requis: true }),
          nb("rabais", "Premier rabais en %, de 0 à 100.", { id: "b4", min: 0, max: 100, requis: true }),
          nb("rabais2", "Second rabais en %, appliqué sur le prix déjà réduit (facultatif).", { id: "c4", min: 0, max: 100, defaut: 0 }),
          oui("taxes", "Ajouter la TPS et la TVQ au prix final.", { id: "t4" }),
        ],
        calculer(v) {
          const r = pourcentageModule().rabais(v.prix, v.rabais, v.rabais2, v.taxes), c = (x) => x / 100;
          return { resume: `Prix final ${srvM(r.total)}${v.taxes ? " taxes comprises" : ""} : vous économisez ${srvM(r.economie)} (${srvN(r.rabaisTotal, 1)} % au total).`, lignes: [SRV_LIGNE("Prix après rabais", srvM(r.final), c(r.final), "CAD"), SRV_LIGNE("Économie", srvM(r.economie), c(r.economie), "CAD"), SRV_LIGNE("Rabais total", `${srvN(r.rabaisTotal, 1)} %`, Math.round(r.rabaisTotal * 100) / 100, "%")].concat(v.taxes ? [SRV_LIGNE("Taxes (TPS et TVQ)", srvM(r.tps + r.tvq), c(r.tps + r.tvq), "CAD"), SRV_LIGNE("Prix final taxes comprises", srvM(r.total), c(r.total), "CAD")] : []) };
        },
      },
      {
        id: "f-hausse",
        exemple: "prix_hausse=100&hausse=3",
        params: [nb("prix_hausse", "Prix de départ en dollars.", { id: "a5", min: 0, max: 1e9, requis: true }), nb("hausse", "Hausse en %, de -100 à 1000 (négatif pour une baisse).", { id: "b5", min: -100, max: 1000, requis: true })],
        calculer(v) {
          const r = pourcentageModule().hausse(v.prix_hausse, v.hausse);
          return { resume: `${srvD(v.prix_hausse)} ${v.hausse >= 0 ? "plus" : "moins"} ${srvN(Math.abs(v.hausse), 2)} % = ${srvM(r.nouveau)}.`, lignes: [SRV_LIGNE("Nouveau prix", srvM(r.nouveau), r.nouveau / 100, "CAD"), SRV_LIGNE("Écart", `${r.ecart >= 0 ? "+" : ""}${srvM(r.ecart)}`, r.ecart / 100, "CAD")] };
        },
      },
    ],
  },

  // ----- Lot 1 -----
  "/taxe-de-bienvenue": {
    groupes: [
      {
        id: "f",
        exemple: "prix=450000&ville=montreal",
        params: [
          nb("prix", "Prix d'achat en dollars.", { id: "pr", min: 0, max: 1e10, requis: true }),
          nb("valeur", "Valeur marchande de l'immeuble en dollars (valeur au rôle × facteur comparatif), facultative : la base d'imposition est la plus élevée des deux.", { id: "va", min: 0, max: 1e10, defaut: 0 }),
          ch("ville", "autre : tranches de base indexées de la province ; montreal : tranches de la Ville de Montréal.", ["autre", "montreal"], { id: "vi", defaut: "autre" }),
          ch("annee", "Exercice (année du transfert) : " + Object.keys(BIENVENUE.annees).join(" ou ") + ".", Object.keys(BIENVENUE.annees), { id: "an", defaut: String(BIENVENUE.exercice) }),
          oui("premiere", "Première habitation : estimer le crédit d'impôt remboursable pour l'accès à la propriété.", { id: "fh" }),
        ],
        calculer(v) {
          const r = bienvenueModule(BIENVENUE).calcul({ prix: v.prix, valeur: v.valeur, ville: v.ville, annee: +v.annee, premiere: v.premiere });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = r.lignes.map((x) => SRV_LIGNE(`${srvN(x.taux * 100, 1)} % de ${srvD(x.a - x.de)} (${srvD(x.de)} à ${srvD(x.a)})`, srvD(x.montant), Math.round(x.montant * 100) / 100, "CAD"));
          l.push(SRV_LIGNE("Base d'imposition", srvD(r.base), r.base, "CAD"), SRV_LIGNE("Taux moyen", `${srvN(r.tauxMoyen * 100, 2)} %`, Math.round(r.tauxMoyen * 10000) / 10000));
          if (v.premiere) l.push(SRV_LIGNE("Crédit d'impôt, première habitation (estimation)", srvD(r.credit), r.credit, "CAD"), SRV_LIGNE("Coût net après le crédit", srvD(r.net), r.net, "CAD"));
          return {
            resume: `Droits de mutation de ${srvD(r.droit)} pour une base d'imposition de ${srvD(r.base)} (${v.ville === "montreal" ? "Montréal" : "tranches de base"}, exercice ${v.annee}). Estimation, pas un avis.`,
            lignes: [SRV_LIGNE("Droits de mutation", srvD(r.droit), r.droit, "CAD")].concat(l),
          };
        },
      },
    ],
  },

  "/voiture-electrique": {
    groupes: [
      {
        id: "f",
        exemple: "distance_km=15000&essence_l100=8.5&prix_litre=1.75&elec_kwh100=18",
        params: [
          nb("distance_km", "Distance parcourue par année en kilomètres.", { id: "km", min: 0, max: 1e6, requis: true }),
          nb("essence_l100", "Consommation de la voiture à essence en L/100 km.", { id: "l", min: 0.1, max: 100, requis: true }),
          nb("prix_litre", "Prix de l'essence en $/L.", { id: "pl", min: 0, max: 20, requis: true }),
          nb("elec_kwh100", "Consommation de la voiture électrique en kWh/100 km.", { id: "k", min: 0.1, max: 200, requis: true }),
          nb("prix_kwh_cents", "Prix de l'électricité en ¢/kWh (par défaut la première tranche du tarif D d'Hydro-Québec).", { id: "c", min: 0, max: 1000, defaut: TARIF_D.tranche1 }),
          oui("taxes", "Ajouter la TPS et la TVQ au prix de l'électricité.", { id: "tx", defaut: true }),
          nb("surcout", "Surcoût d'achat de la voiture électrique en dollars (facultatif).", { id: "sc", min: 0, max: 1e7, defaut: 0 }),
        ],
        calculer(v) {
          const r = voitureModule().calcul({ km: v.distance_km, l100: v.essence_l100, prixL: v.prix_litre, kwh100: v.elec_kwh100, cents: v.prix_kwh_cents, taxes: v.taxes, surcout: v.surcout }), c = (x) => Math.round(x * 100) / 100;
          const l = [SRV_LIGNE("Essence : au 100 km", srvD(r.ess100), c(r.ess100), "CAD"), SRV_LIGNE("Électrique : au 100 km", srvD(r.el100), c(r.el100), "CAD"), SRV_LIGNE("Essence : par année", `${srvD(r.essAn)} (${srvN(r.litresAn, 0)} L)`, c(r.essAn), "CAD"), SRV_LIGNE("Électrique : par année", `${srvD(r.elAn)} (${srvN(r.kwhAn, 0)} kWh)`, c(r.elAn), "CAD"), SRV_LIGNE("Économie par année", srvD(r.economie), c(r.economie), "CAD"), SRV_LIGNE("Coût de l'électrique en % de l'essence", `${srvN(r.ratio * 100, 0)} %`, Math.round(r.ratio * 100), "%")];
          if (v.surcout > 0) l.push(SRV_LIGNE("Années pour amortir le surcoût", r.annees === null ? "jamais à ce rythme" : srvN(r.annees, 1), r.annees === null ? null : Math.round(r.annees * 10) / 10, "années"));
          return { resume: r.economie >= 0 ? `L'électrique économise environ ${srvD(r.economie)} par année (${srvD(r.el100)} contre ${srvD(r.ess100)} aux 100 km) au tarif D d'Hydro-Québec en vigueur le ${srvJour(TARIF_D.entreEnVigueur)} ; estimation.` : `Avec ces prix, l'électrique coûte ${srvD(-r.economie)} de plus par année ; estimation.`, lignes: l };
        },
      },
    ],
  },

  "/frais-de-garde": {
    groupes: [
      {
        id: "f",
        exemple: "revenu=85000&enfants_moins_7=1&frais=9000",
        params: [
          nb("revenu", "Revenu familial annuel en dollars.", { id: "rv", min: 0, max: 1e8, requis: true }),
          nb("enfants_moins_7", "Nombre d'enfants de moins de 7 ans.", { id: "n1", type: "entier", min: 0, max: 20, defaut: 1 }),
          nb("enfants_7_13", "Nombre d'autres enfants admissibles (7 à 13 ans).", { id: "n2", type: "entier", min: 0, max: 20, defaut: 0 }),
          nb("frais", "Frais de garde payés par année dans un service non subventionné, en dollars.", { id: "fr", min: 0, max: 1e6, requis: true }),
          nb("jours", "Jours de service par année au CPE ou en garderie subventionnée.", { id: "jo", type: "entier", min: 1, max: 366, defaut: 260 }),
        ],
        calculer(v) {
          if (v.enfants_moins_7 + v.enfants_7_13 < 1) throw srvRefus("Il faut au moins un enfant.");
          const r = gardeModule(GARDE).comparer({ revenu: v.revenu, moins7: v.enfants_moins_7, autres: v.enfants_7_13, frais: v.frais, jours: v.jours }), c = r.credit, d = (x) => Math.round(x * 100) / 100;
          return {
            resume: `Crédit d'impôt de ${srvD(c.credit)} (taux de ${srvN(c.taux * 100, 0)} %) : le service non subventionné coûte ${srvD(c.net)} par année après le crédit, contre ${srvD(r.cpe.annuel)} au tarif d'un CPE (${srvN(GARDE.cpe.tarifJour)} $ par jour). Estimation, pas un conseil fiscal.`,
            lignes: [SRV_LIGNE("Taux du crédit", `${srvN(c.taux * 100, 0)} %`, c.taux), SRV_LIGNE("Frais retenus", srvD(c.admis), d(c.admis), "CAD"), SRV_LIGNE("Plafond des frais", srvD(c.plafond), c.plafond, "CAD"), SRV_LIGNE("Crédit d'impôt du Québec", srvD(c.credit), d(c.credit), "CAD"), SRV_LIGNE("Coût net en service non subventionné", srvD(c.net), d(c.net), "CAD"), SRV_LIGNE("Tarif d'un CPE par année", srvD(r.cpe.annuel), d(r.cpe.annuel), "CAD"), SRV_LIGNE("Écart (positif : le CPE coûte moins)", srvD(r.ecart), d(r.ecart), "CAD")],
          };
        },
      },
    ],
  },

  "/celi": {
    groupes: [
      {
        id: "f-celi",
        exemple: "naissance=1990&arrivee=2015&cotise=50000&retraits_avant=5000",
        params: [
          nb("naissance", "Année de naissance.", { id: "na", type: "entier", min: 1900, max: 2200, requis: true }),
          nb("arrivee", "Année d'arrivée au Canada (facultatif : les droits commencent cette année-là si elle est postérieure à la majorité).", { id: "ar", type: "entier", min: 1900, max: 2200 }),
          nb("cotise", "Total cotisé à vie en dollars, cette année comprise.", { id: "co", min: 0, max: 1e9, defaut: 0 }),
          nb("retraits_avant", "Total retiré avant cette année en dollars.", { id: "ra", min: 0, max: 1e9, defaut: 0 }),
          nb("retraits_annee", "Retiré cette année en dollars (remis dans les droits le 1er janvier suivant).", { id: "rc", min: 0, max: 1e9, defaut: 0 }),
          nb("annee", "Année du calcul (une année pour laquelle le plafond est dans la table).", { id: "an", type: "entier", min: 2009, max: 2200, defaut: CELI.annee }),
        ],
        calculer(v) {
          if (v.naissance > v.annee) throw srvRefus("La naissance est après l'année du calcul.");
          if (v.arrivee !== undefined && v.arrivee > v.annee) throw srvRefus("L'arrivée est après l'année du calcul.");
          const r = celiModule(CELI).droits({ naissance: v.naissance, arrivee: v.arrivee || 0, annee: v.annee, cotise: v.cotise, retraitsAvant: v.retraits_avant, retraitsCetteAnnee: v.retraits_annee });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE(r.disponibles >= 0 ? "Droits de cotisation disponibles" : "Excédent de cotisation", srvD(Math.abs(r.disponibles)), Math.round(r.disponibles * 100) / 100, "CAD"), SRV_LIGNE("Droits cumulés depuis " + r.debut, srvD(r.cumul), r.cumul, "CAD"), SRV_LIGNE(`Plafond de ${v.annee}`, srvD(r.plafondAnnee), r.plafondAnnee, "CAD")];
          if (v.retraits_annee > 0) l.push(SRV_LIGNE("Droits au 1er janvier prochain (avant le nouveau plafond)", srvD(r.auPremierJanvier), Math.round(r.auPremierJanvier * 100) / 100, "CAD"));
          return { resume: r.disponibles >= 0 ? `Droits de cotisation au CELI estimés à ${srvD(r.disponibles)} en ${v.annee} (cumul depuis ${r.debut} : ${srvD(r.cumul)}). Estimation : vos droits exacts sont dans Mon dossier de l'ARC.` : `Cotisations de ${srvD(-r.disponibles)} au-delà des droits estimés : l'ARC impose 1 % par mois sur l'excédent.`, lignes: l };
        },
      },
      {
        id: "f-celiapp",
        exemple: "ouverture=2024&cotise_celiapp=8000",
        params: [
          nb("ouverture", "Année d'ouverture du premier CELIAPP (2023 ou après).", { id: "oa", type: "entier", min: 2000, max: 2200, requis: true }),
          nb("cotise_celiapp", "Total cotisé ou transféré à vie en dollars, cette année comprise.", { id: "cc", min: 0, max: 1e9, defaut: 0 }),
          nb("annee_celiapp", "Année du calcul.", { id: "aa", type: "entier", min: 2000, max: 2200, defaut: CELI.annee }),
        ],
        calculer(v) {
          if (v.ouverture > v.annee_celiapp) throw srvRefus("L'ouverture est après l'année du calcul.");
          const r = celiModule(CELI).celiapp({ ouverture: v.ouverture, annee: v.annee_celiapp, cotise: v.cotise_celiapp });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Droits de participation disponibles", srvD(r.disponibles), r.disponibles, "CAD"), SRV_LIGNE(`Droits de ${v.annee_celiapp}`, srvD(r.droitsAnnee), r.droitsAnnee, "CAD"), SRV_LIGNE("Reste avant le plafond à vie", srvD(r.restantVie), r.restantVie, "CAD")];
          if (r.excedent > 0) l.push(SRV_LIGNE("Cotisations au-delà des droits estimés", srvD(r.excedent), r.excedent, "CAD"));
          return { resume: `Droits de participation au CELIAPP estimés à ${srvD(r.disponibles)} en ${v.annee_celiapp} ; il reste ${srvD(r.restantVie)} avant le plafond à vie. Estimation prudente (cotisations supposées faites le plus tôt possible).`, lignes: l };
        },
      },
    ],
  },

  "/calcul-de-dates": {
    groupes: [
      {
        id: "f-age",
        exemple: "naissance=1990-05-15&au=2026-11-12",
        params: [
          { nom: "naissance", type: "date", id: "nn", requis: true, doc: "Date de naissance, AAAA-MM-JJ." },
          { nom: "au", type: "date", id: "au", doc: "Date de référence, AAAA-MM-JJ (par défaut : aujourd'hui, en UTC)." },
        ],
        calculer(v) {
          const D = datesModule(), r = D.age(v.naissance, v.au || new Date().toISOString().slice(0, 10));
          if (!r.ok) throw srvRefus(r.erreur);
          const pl = (n, u, p) => `${n} ${n > 1 ? p || u + "s" : u}`;
          return {
            resume: `${pl(r.ans, "an")}${r.mois ? ", " + pl(r.mois, "mois", "mois") : ""}${r.jours ? " et " + pl(r.jours, "jour") : ""} (${srvN(r.totalJours, 0)} jours).`,
            lignes: [SRV_LIGNE("Âge", `${pl(r.ans, "an")}, ${pl(r.mois, "mois", "mois")} et ${pl(r.jours, "jour")}`), SRV_LIGNE("Jours vécus", srvN(r.totalJours, 0), r.totalJours, "jours"), SRV_LIGNE("Semaines complètes", srvN(r.semaines, 0), r.semaines, "semaines"), SRV_LIGNE("Jour de naissance", r.nee), SRV_LIGNE("Prochain anniversaire", srvJour(r.prochain) + ` (${r.ageProchain} ans, ${r.joursAvant === 0 ? "aujourd'hui" : "dans " + pl(r.joursAvant, "jour")})`)],
          };
        },
      },
      {
        id: "f-entre",
        exemple: "debut=2026-01-01&fin=2026-12-31",
        params: [
          { nom: "debut", type: "date", id: "e1", requis: true, doc: "Première date, AAAA-MM-JJ." },
          { nom: "fin", type: "date", id: "e2", requis: true, doc: "Seconde date, AAAA-MM-JJ (peut être avant la première)." },
        ],
        calculer(v) {
          const r = datesModule().entre(v.debut, v.fin);
          if (!r.ok) throw srvRefus(r.erreur);
          const pl = (n, u, p) => `${n} ${n > 1 ? p || u + "s" : u}`;
          return {
            resume: `${pl(r.jours, "jour")} entre le ${srvJour(r.debut)} et le ${srvJour(r.fin)}.`,
            lignes: [SRV_LIGNE("Jours", String(r.jours), r.jours, "jours"), SRV_LIGNE("Semaines et jours", `${pl(r.semaines, "semaine")}${r.resteJours ? " et " + pl(r.resteJours, "jour") : ""}`), SRV_LIGNE("Années, mois et jours", `${r.ans ? pl(r.ans, "an") + ", " : ""}${pl(r.mois, "mois", "mois")} et ${pl(r.joursEcart, "jour")}`)],
          };
        },
      },
      {
        id: "f-plus",
        exemple: "date=2026-11-12&nombre=90&unite=jours",
        params: [
          { nom: "date", type: "date", id: "p0", requis: true, doc: "Date de départ, AAAA-MM-JJ." },
          nb("nombre", "Nombre à ajouter (négatif pour reculer), de -1 000 000 à 1 000 000.", { id: "pn", type: "entier", min: -1e6, max: 1e6, requis: true }),
          ch("unite", "Unité : jours, semaines, mois ou ans.", ["jours", "semaines", "mois", "ans"], { id: "pu", defaut: "jours" }),
        ],
        calculer(v) {
          const r = datesModule().ajouter(v.date, v.nombre, v.unite);
          if (!r.ok) throw srvRefus(r.erreur);
          return { resume: `${srvJour(v.date)} ${v.nombre >= 0 ? "plus" : "moins"} ${Math.abs(v.nombre)} ${v.unite} : ${srvJour(r.date)} (${r.jourSemaine}).`, lignes: [SRV_LIGNE("Date obtenue", srvJour(r.date), r.date), SRV_LIGNE("Jour de la semaine", r.jourSemaine)] };
        },
      },
    ],
  },

  // ----- Lot 2 -----
  "/loyer": {
    groupes: [
      {
        id: "f",
        exemple: "loyer=950&taxes_avant=10000&taxes_apres=11000&logements=4",
        params: [
          nb("loyer", "Loyer mensuel actuel en dollars.", { id: "lo", min: 1, max: 1e6, requis: true }),
          ch("bail", "Année de la période du bail renouvelé (" + TAL.periodes.map((p) => `${p.annee} : du ${p.debut} au ${p.fin}`).join(" ; ") + ").", TAL.periodes.map((p) => String(p.annee)), { id: "bl", defaut: String(TAL.annee) }),
          nb("services", "Part du loyer, par mois, qui paie des services rattachés à la personne même du locataire (aînés), en dollars.", { id: "sv", min: 0, max: 1e6, defaut: 0 }),
          nb("taxes_avant", "Taxes foncières de l'immeuble, année précédente, en dollars.", { id: "ta", min: 0, max: 1e10, defaut: 0 }),
          nb("taxes_apres", "Taxes foncières de l'immeuble, cette année, en dollars.", { id: "tb", min: 0, max: 1e10, defaut: 0 }),
          nb("assurances_avant", "Assurances de l'immeuble, année précédente, en dollars.", { id: "aa", min: 0, max: 1e10, defaut: 0 }),
          nb("assurances_apres", "Assurances de l'immeuble, cette année, en dollars.", { id: "ab", min: 0, max: 1e10, defaut: 0 }),
          nb("immobilisations", "Dépenses d'immobilisation (travaux majeurs), coût total en dollars.", { id: "im", min: 0, max: 1e10, defaut: 0 }),
          nb("logements", "Nombre de logements de l'immeuble.", { id: "nl", type: "entier", min: 1, max: 10000, defaut: 1 }),
        ],
        calculer(v) {
          const r = loyerModule(TAL).calcul({ loyer: v.loyer, annee: +v.bail, services: v.services, taxesAvant: v.taxes_avant, taxesApres: v.taxes_apres, assurAvant: v.assurances_avant, assurApres: v.assurances_apres, immo: v.immobilisations, logements: v.logements });
          if (!r.ok) throw srvRefus(r.erreur);
          const c = (x) => Math.round(x * 100) / 100, l = [SRV_LIGNE(`Pourcentage de base (${srvN(r.pourcentageBase * 100, 1)} %)`, srvD(r.base), c(r.base), "CAD/mois")];
          if (r.services > 0) l.push(SRV_LIGNE(`Services rattachés à la personne (${srvN(r.periode.services * 100, 1)} %)`, srvD(r.services), c(r.services), "CAD/mois"));
          if (r.taxes > 0) l.push(SRV_LIGNE("Taxes : part de la hausse au-delà de la base", srvD(r.taxes), c(r.taxes), "CAD/mois"));
          if (r.assurances > 0) l.push(SRV_LIGNE("Assurances : part de la hausse au-delà de la base", srvD(r.assurances), c(r.assurances), "CAD/mois"));
          if (r.immobilisation > 0) l.push(SRV_LIGNE("Dépenses d'immobilisation (par logement)", srvD(r.immobilisation), c(r.immobilisation), "CAD/mois"));
          l.push(SRV_LIGNE("Augmentation mensuelle", srvD(r.total), c(r.total), "CAD/mois"), SRV_LIGNE("Augmentation en %", `${srvN(r.pourcentage * 100, 1)} %`, Math.round(r.pourcentage * 10000) / 10000), SRV_LIGNE("Nouveau loyer mensuel", srvD(r.nouveau), c(r.nouveau), "CAD/mois"));
          return { resume: `Nouveau loyer estimé : ${srvD(r.nouveau)} par mois, soit ${srvD(r.total)} (${srvN(r.pourcentage * 100, 1)} %) de plus, selon la méthode du TAL pour les avis donnés à compter du 1er janvier 2026. Estimation, pas le calcul officiel du Tribunal.`, lignes: l };
        },
      },
    ],
  },

  "/rqap": {
    groupes: [
      {
        id: "f",
        exemple: "revenu=65000&regime=base&parent=naissance",
        params: [
          nb("revenu", "Revenu annuel assurable en dollars (au moins 2 000 $).", { id: "rv", min: 2000, max: 1e8, requis: true }),
          ch("regime", "base : régime de base (longue durée) ; particulier : régime particulier (courte durée).", Object.keys(RQAP.regimes), { id: "rg", defaut: "base" }),
          ch("parent", "naissance : le parent qui a donné naissance (maternité) ; autre : l'autre parent (paternité).", ["naissance", "autre"], { id: "pa", defaut: "naissance" }),
          nb("semaines_parentales", "Semaines parentales partageables que ce parent prend (facultatif : toutes par défaut).", { id: "pt", type: "entier", min: 0, max: 32 }),
        ],
        calculer(v) {
          const r = rqapModule(RQAP).calcul({ revenu: v.revenu, regime: v.regime, parent: v.parent, parentales: v.semaines_parentales });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = r.lignes.map((x) => SRV_LIGNE(`${x.nom} : ${x.semaines} semaine${x.semaines > 1 ? "s" : ""} à ${srvN(x.pourcentage * 100, 0)} %`, `${srvD(x.hebdo)} par semaine ; ${srvD(x.total)}`, x.hebdo, "CAD/semaine"));
          l.push(SRV_LIGNE("Revenu hebdomadaire moyen" + (r.plafonne ? " (plafonné au maximum assurable)" : ""), srvD(r.hebdoMoyen), Math.round(r.hebdoMoyen * 100) / 100, "CAD/semaine"), SRV_LIGNE("Total des prestations", srvD(r.total), r.total, "CAD"), SRV_LIGNE("Semaines", String(r.semaines), r.semaines, "semaines"), SRV_LIGNE(`Cotisation annuelle du salarié (${srvN(RQAP.cotisation.salarie * 100, 3)} %)`, srvD(r.cotisation), r.cotisation, "CAD"));
          return { resume: `Prestations brutes estimées de ${srvD(r.total)} sur ${r.semaines} semaines (${r.regime.nom}). Estimation : voir le simulateur du RQAP.`, lignes: l };
        },
      },
    ],
  },

  "/assurance-emploi": {
    groupes: [
      {
        id: "f",
        exemple: "remuneration=55000&periode=annuel",
        params: [
          nb("remuneration", "Rémunération assurable moyenne en dollars.", { id: "rm", min: 0, max: 1e8, requis: true }),
          ch("periode", "annuel : le montant est annuel ; hebdomadaire : le montant est hebdomadaire.", ["annuel", "hebdomadaire"], { id: "pe", defaut: "annuel" }),
        ],
        calculer(v) {
          const r = aeModule(AE).calcul({ remuneration: v.remuneration, periode: v.periode });
          return {
            resume: `Prestation de base estimée à ${srvD(r.prestation)} par semaine (${srvN(AE.taux * 100, 0)} % de la rémunération assurable, maximum ${srvD(AE.maximumHebdo)}), avant impôt. Estimation.`,
            lignes: [SRV_LIGNE("Prestation hebdomadaire", srvD(r.prestation), r.prestation, "CAD/semaine"), SRV_LIGNE("Rémunération hebdomadaire moyenne", srvD(r.moyenne), Math.round(r.moyenne * 100) / 100, "CAD/semaine"), SRV_LIGNE("Rémunération assurable retenue", srvD(r.assurable) + (r.plafonne ? " (plafonnée)" : ""), Math.round(r.assurable * 100) / 100, "CAD/semaine"), SRV_LIGNE("Maximum de la rémunération annuelle assurable", srvD(AE.maximumAssurable), AE.maximumAssurable, "CAD"), SRV_LIGNE("Prestation maximale", srvD(AE.maximumHebdo), AE.maximumHebdo, "CAD/semaine")],
          };
        },
      },
    ],
  },

  "/allocations-enfants": {
    groupes: [
      {
        id: "f-ace",
        exemple: "revenu_familial=60000&enfants_moins_6=2&enfants_6_17=0",
        params: [
          nb("revenu_familial", "Revenu familial net rajusté de l'année de base, en dollars.", { id: "rf", min: 0, max: 1e9, requis: true }),
          nb("enfants_moins_6", "Nombre d'enfants de moins de 6 ans.", { id: "m6", type: "entier", min: 0, max: 50, defaut: 1 }),
          nb("enfants_6_17", "Nombre d'enfants de 6 à 17 ans.", { id: "m7", type: "entier", min: 0, max: 50, defaut: 0 }),
        ],
        calculer(v) {
          const r = enfantsModule(ENFANTS).ace({ revenu: v.revenu_familial, moins6: v.enfants_moins_6, de6a17: v.enfants_6_17 });
          if (!r.ok) throw srvRefus(r.erreur);
          return { resume: `ACE estimée à ${srvD(r.annuel)} par année (${srvD(r.mensuel)} par mois), ${ENFANTS.periode}. Non imposable.`, lignes: [SRV_LIGNE("ACE par année", srvD(r.annuel), r.annuel, "CAD"), SRV_LIGNE("ACE par mois", srvD(r.mensuel), r.mensuel, "CAD"), SRV_LIGNE("Montant maximal", srvD(r.maximum), r.maximum, "CAD"), SRV_LIGNE("Réduction", srvD(r.reduction), Math.round(r.reduction * 100) / 100, "CAD")] };
        },
      },
      {
        id: "f-af",
        exemple: "revenu_familial_qc=75000&famille=couple&enfants=2",
        params: [
          nb("revenu_familial_qc", "Revenu familial de l'année de base (ligne 275 de la déclaration du Québec), en dollars.", { id: "rq", min: 0, max: 1e9, requis: true }),
          ch("famille", "couple ou monoparentale.", ["couple", "monoparentale"], { id: "cp", defaut: "couple" }),
          nb("enfants", "Nombre d'enfants de moins de 18 ans.", { id: "ne", type: "entier", min: 0, max: 50, defaut: 1 }),
          nb("enfants_4_16", "Dont enfants de 4 à 16 ans (supplément pour fournitures scolaires).", { id: "ns", type: "entier", min: 0, max: 50, defaut: 0 }),
          nb("enfants_handicapes", "Dont enfants handicapés (supplément pour enfant handicapé).", { id: "nh", type: "entier", min: 0, max: 50, defaut: 0 }),
        ],
        calculer(v) {
          const r = enfantsModule(ENFANTS).af({ revenu: v.revenu_familial_qc, famille: v.famille, enfants: v.enfants, scolaires: v.enfants_4_16, handicapes: v.enfants_handicapes });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Allocation de base par année", srvD(r.base), r.base, "CAD"), SRV_LIGNE("Allocation de base par mois", srvD(r.mensuelBase), r.mensuelBase, "CAD"), SRV_LIGNE("Maximum (sans réduction)", srvD(r.maximum), r.maximum, "CAD"), SRV_LIGNE("Minimum", srvD(r.minimum), r.minimum, "CAD"), SRV_LIGNE("Seuil de réduction", srvD(r.seuil), r.seuil, "CAD")];
          if (r.scolaire) l.push(SRV_LIGNE("Fournitures scolaires", srvD(r.scolaire), r.scolaire, "CAD"));
          if (r.handicap) l.push(SRV_LIGNE("Supplément pour enfant handicapé", srvD(r.handicap), r.handicap, "CAD"));
          l.push(SRV_LIGNE("Total par année", srvD(r.total), r.total, "CAD"));
          return { resume: `Allocation famille estimée à ${srvD(r.total)} par année (dont ${srvD(r.base)} d'allocation de base), ${ENFANTS.periode}. Estimation.`, lignes: l };
        },
      },
    ],
  },

  "/remboursement-maison-neuve": {
    groupes: [
      {
        id: "f",
        exemple: "prix=400000&premiere=oui",
        params: [
          nb("prix", "Prix d'achat, taxes non comprises, en dollars.", { id: "pr", min: 1, max: 1e10, requis: true }),
          nb("valeur", "Juste valeur marchande en dollars (facultatif : par défaut le prix).", { id: "va", min: 0, max: 1e10, defaut: 0 }),
          oui("premiere", "Première habitation : remboursement de la TPS pour les acheteurs d'une première habitation.", { id: "fh" }),
        ],
        calculer(v) {
          const r = maisonModule(MAISON).calcul({ prix: v.prix, valeur: v.valeur, premiere: v.premiere });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("TPS sur le prix", srvD(r.tps), r.tps, "CAD"), SRV_LIGNE("TVQ sur le prix", srvD(r.tvq), r.tvq, "CAD"), SRV_LIGNE("Remboursement pour habitations neuves (TPS)", srvD(r.rhn), r.rhn, "CAD")];
          if (v.premiere) l.push(SRV_LIGNE("Remboursement première habitation (TPS)", srvD(r.premiere), r.premiere, "CAD"));
          l.push(SRV_LIGNE("Remboursement fédéral total", srvD(r.federal), r.federal, "CAD"), SRV_LIGNE("Remboursement partiel de la TVQ", srvD(r.quebec), r.quebec, "CAD"), SRV_LIGNE("Total remboursé", srvD(r.total), r.total, "CAD"), SRV_LIGNE("Taxes nettes à payer", srvD(r.net), r.net, "CAD"));
          return { resume: `Remboursements estimés de ${srvD(r.total)} (TPS ${srvD(r.federal)}, TVQ ${srvD(r.quebec)}) pour une habitation neuve de ${srvD(v.prix)}, valeur marchande retenue ${srvD(r.valeur)}. Estimation, pas un avis.`, lignes: l };
        },
      },
    ],
  },

  "/fuseaux-horaires": {
    groupes: [
      {
        id: "f",
        exemple: "date=2026-07-15&heure=14:00&ville_depart=montreal&ville_2=paris&ville_3=tokyo",
        params: [
          { nom: "date", type: "date", id: "da", doc: "Date de la réunion, AAAA-MM-JJ (par défaut : aujourd'hui, en UTC)." },
          { nom: "heure", type: "heure", id: "he", defaut: "14:00", doc: "Heure de la réunion chez la ville de départ, HH:MM." },
          ch("ville_depart", "Ville de départ.", fuseauxModule().VILLES.map((x) => x.id), { id: "dp", defaut: "montreal" }),
          ch("ville_2", "Seconde ville.", fuseauxModule().VILLES.map((x) => x.id), { id: "v2", defaut: "paris" }),
          ch("ville_3", "Troisième ville (facultatif).", fuseauxModule().VILLES.map((x) => x.id), { id: "v3" }),
          ch("ville_4", "Quatrième ville (facultatif).", fuseauxModule().VILLES.map((x) => x.id), { id: "v4" }),
          ch("ville_5", "Cinquième ville (facultatif).", fuseauxModule().VILLES.map((x) => x.id), { id: "v5" }),
        ],
        calculer(v) {
          const K = fuseauxModule(), villes = [v.ville_2, v.ville_3, v.ville_4, v.ville_5].filter(Boolean), jourR = v.date || new Date().toISOString().slice(0, 10);
          const o = { jour: jourR, heure: v.heure, depart: v.ville_depart, villes }, r = K.convertir(o);
          if (!r.ok) throw srvRefus(r.erreur);
          const f = K.fenetres(o), etq = (d, ete) => `${K.etiquette(d)}${ete ? ", heure avancée" : ""}`;
          const l = [SRV_LIGNE(`${r.depart.nom} (départ), ${etq(r.depart.decalage, r.depart.avancee)}`, r.depart.heure)];
          r.lignes.forEach((x) => l.push(SRV_LIGNE(`${x.nom}, ${etq(x.decalage, x.avancee)}`, `${x.heure}${x.deltaJour > 0 ? " (le lendemain)" : x.deltaJour < 0 ? " (la veille)" : ""}${x.bureau ? " : heures de bureau" : " : hors des heures de bureau"}`, `${x.jour}T${x.heure}`)));
          l.push(SRV_LIGNE("Heures de départ où tout le monde est entre 8 h et 18 h", f.length ? `${f[0]} à ${f[f.length - 1]} (heure de ${r.depart.nom})` : "aucune"));
          return { resume: `${r.depart.heure} à ${r.depart.nom} le ${srvJour(r.depart.jour)} : ${r.lignes.map((x) => `${x.heure} à ${x.nom}${x.deltaJour ? (x.deltaJour > 0 ? " (lendemain)" : " (veille)") : ""}`).join(", ")}.${r.existe ? "" : " Cette heure n'existe pas (passage à l'heure avancée) : l'heure suivante est retenue."}${r.repete ? " Cette heure se répète (fin de l'heure avancée) : la première est retenue." : ""}`, lignes: l };
        },
      },
    ],
  },

  "/vacances-feries": {
    groupes: [
      {
        id: "f-vac",
        exemple: "salaire=52000&service=3plus",
        params: [
          nb("salaire", "Salaire brut gagné pendant l'année de référence, en dollars.", { id: "sa", min: 0, max: 1e8, requis: true }),
          ch("service", "Service continu à la fin de l'année de référence : moins1 (moins d'un an), 1a3 (1 an à moins de 3 ans), 3plus (3 ans ou plus).", ["moins1", "1a3", "3plus"], { id: "se", defaut: "1a3" }),
          nb("mois_service", "Mois complets de service (seulement si moins d'un an), de 0 à 11.", { id: "mo", type: "entier", min: 0, max: 11, defaut: 0 }),
        ],
        calculer(v) {
          const r = vacancesModule(VACANCES).vacances({ salaire: v.salaire, service: v.service, mois: v.mois_service });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Taux de l'indemnité", srvP(r.taux, 0), r.taux), SRV_LIGNE("Indemnité de vacances", srvD(r.indemnite), r.indemnite, "CAD")];
          if (r.semaines === null) l.push(SRV_LIGNE("Vacances", `${r.jours} jour${r.jours > 1 ? "s" : ""} (1 jour par mois complet de service, au plus 2 semaines)`, r.jours, "jours"));
          else l.push(SRV_LIGNE("Vacances", `${r.semaines} semaines continues`, r.semaines, "semaines"), SRV_LIGNE("Indemnité par semaine de vacances", srvD(r.parSemaine), r.parSemaine, "CAD"));
          return { resume: `Indemnité de vacances de ${srvD(r.indemnite)} (${srvP(r.taux, 0)} du salaire brut de l'année de référence, ${r.palier.nom}). Estimation, normes du travail.`, lignes: l };
        },
      },
      {
        id: "f-fe",
        exemple: "salaire_4_semaines=3200",
        params: [nb("salaire_4_semaines", "Salaire gagné pendant les 4 dernières semaines complètes de paie, heures supplémentaires exclues, en dollars.", { id: "s4", min: 0, max: 1e7, requis: true })],
        calculer(v) {
          const r = vacancesModule(VACANCES).ferie({ salaire: v.salaire_4_semaines });
          return { resume: `Indemnité d'un jour férié : ${srvD(r.indemnite)} (1/20 de ${srvD(v.salaire_4_semaines)}).`, lignes: [SRV_LIGNE("Indemnité d'un jour férié", srvD(r.indemnite), r.indemnite, "CAD")] };
        },
      },
      {
        id: "f-li",
        exemple: "annee=2026",
        params: [nb("annee", "Année des jours fériés, de 1900 à 2100.", { id: "an", type: "entier", min: 1900, max: 2100, requis: true })],
        calculer(v) {
          const f = vacancesModule(VACANCES).feries(v.annee), cour = (s) => srvEspaces(new Date(s + "T00:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }));
          const l = f.map((x) => SRV_LIGNE(x.nom, x.alt ? `Vendredi saint : ${cour(x.date)} ; lundi de Pâques : ${cour(x.alt)}` : cour(x.date), x.date));
          return { resume: `Les ${f.length} jours fériés chômés et payés de ${v.annee} au Québec.`, lignes: l };
        },
      },
    ],
  },

  "/capacite-emprunt": {
    groupes: [
      {
        id: "f",
        exemple: "revenu=120000&dettes=400&mise_de_fonds=60000&taux=4.5",
        params: [
          nb("revenu", "Revenu brut annuel du ménage en dollars.", { id: "rv", min: 1, max: 1e7, requis: true }),
          nb("dettes", "Paiements mensuels des dettes (auto, cartes, prêts) en dollars.", { id: "de", min: 0, max: 1e7, defaut: 0 }),
          nb("mise_de_fonds", "Mise de fonds en dollars.", { id: "mi", min: 0, max: 1e9, requis: true }),
          nb("taux", "Taux d'intérêt du contrat en pourcentage (le test de résistance est ajouté).", { id: "tx", min: 0, max: 30, requis: true }),
          nb("amortissement", "Amortissement en années, de 5 à 40.", { id: "am", type: "entier", min: 5, max: 40, defaut: 25 }),
          nb("taxes", "Taxes foncières et scolaires par année en dollars.", { id: "ta", min: 0, max: 1e7, defaut: 3600 }),
          nb("chauffage", "Chauffage par mois en dollars.", { id: "ch", min: 0, max: 1e7, defaut: 100 }),
          nb("copropriete", "Frais de copropriété par mois en dollars (la moitié compte dans l'ABD).", { id: "co", min: 0, max: 1e7, defaut: 0 }),
        ],
        calculer(v) {
          const r = empruntModule(EMPRUNT).calcul({ revenu: v.revenu, dettes: v.dettes, mise: v.mise_de_fonds, taux: v.taux, annees: v.amortissement, taxes: v.taxes, chauffage: v.chauffage, condo: v.copropriete });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Taux de qualification (test de résistance)", srvP(r.tauxQualification, 2), r.tauxQualification), SRV_LIGNE(`Paiement hypothécaire maximal (${r.limite})`, `${srvD(r.paiementMax || 0)} par mois`, r.paiementMax || 0, "CAD/mois")];
          if (r.trop) return { resume: "Aucune marge : les taxes, le chauffage et les dettes atteignent déjà les ratios d'endettement ABD et ATD.", lignes: l };
          l.push(SRV_LIGNE("Prêt maximal au taux de qualification", srvD(r.pretMax), r.pretMax, "CAD"), SRV_LIGNE("Prêt hypothécaire", srvD(r.pret), r.pret, "CAD"));
          if (r.prime > 0) l.push(SRV_LIGNE(`Prime d'assurance (${srvP(r.primeTaux, 2)}), ajoutée au prêt`, srvD(r.prime), r.prime, "CAD"));
          l.push(SRV_LIGNE("Mise de fonds minimale requise", srvD(r.miseMin), r.miseMin, "CAD"), SRV_LIGNE("ABD au taux de qualification", srvP(r.abd, 1), r.abd), SRV_LIGNE("ATD au taux de qualification", srvP(r.atd, 1), r.atd), SRV_LIGNE("Paiement mensuel au taux du contrat (estimation)", srvD(r.paiementReel), r.paiementReel, "CAD/mois"));
          return { resume: `Prix d'achat maximal d'environ ${srvD(Math.round(r.prix / 1000) * 1000)} (prêt de ${srvD(r.pret)}, mise de fonds de ${srvD(r.mise)}). Estimation, pas une préautorisation.`, lignes: l };
        },
      },
    ],
  },

  "/carte-de-credit": {
    groupes: [
      {
        id: "f",
        exemple: "solde=5000&taux=19.99&paiement=200",
        params: [
          nb("solde", "Solde de la carte en dollars.", { id: "so", min: 0.01, max: 1e7, requis: true }),
          nb("taux", "Taux d'intérêt annuel en pourcentage.", { id: "tx", min: 0, max: 100, defaut: 19.99 }),
          nb("paiement", "Paiement fixe par mois en dollars (facultatif).", { id: "pf", min: 0.01, max: 1e7 }),
          nb("pourcentage_minimum", "Paiement minimum : pourcentage du solde.", { id: "pc", min: 0, max: 100, defaut: 3 }),
          nb("plancher_minimum", "Paiement minimum : montant plancher en dollars.", { id: "pl", min: 0, max: 1e5, defaut: 10 }),
        ],
        calculer(v) {
          const K = carteModule(), mn = K.rembourser({ solde: v.solde, taux: v.taux, mode: "minimum", pct: v.pourcentage_minimum, plancher: v.plancher_minimum });
          if (!mn.ok) throw srvRefus(mn.erreur);
          const ans = (m) => { const a = Math.floor(m / 12), r = m % 12; return (a ? `${a} an${a > 1 ? "s" : ""}` : "") + (a && r ? " et " : "") + (r ? `${r} mois` : ""); };
          const dire = (r) => (r.jamais ? `jamais remboursé : le paiement ne couvre pas l'intérêt mensuel de ${srvD(r.interetMensuel)}` : r.tropLong ? "plus de 100 ans" : `${ans(r.mois)}, ${srvD(r.interets)} d'intérêts (${srvD(r.total)} au total)`);
          const l = [SRV_LIGNE("Paiement minimum", dire(mn), mn.jamais || mn.tropLong ? null : mn.mois, "mois")];
          let fx = null;
          if (v.paiement !== undefined) { fx = K.rembourser({ solde: v.solde, taux: v.taux, mode: "fixe", paiement: v.paiement }); l.push(SRV_LIGNE(`Paiement fixe de ${srvD(v.paiement)} par mois`, dire(fx), fx.jamais || fx.tropLong ? null : fx.mois, "mois")); }
          const p = fx || mn;
          return { resume: p.jamais ? "Avec ce paiement, la carte n'est jamais remboursée : il ne couvre pas l'intérêt mensuel." : p.tropLong ? "Plus de 100 ans pour rembourser." : `Remboursée en ${ans(p.mois)}, avec ${srvD(p.interets)} d'intérêts. Estimation (sans nouvel achat).`, lignes: l };
        },
      },
    ],
  },

  "/chauffage": {
    groupes: [
      {
        id: "f",
        exemple: "chauffage_kwh=12000&autres_kwh=6000&installation=4000",
        params: [
          nb("chauffage_kwh", "Électricité de chauffage actuelle aux plinthes, en kWh par année.", { id: "ch", min: 1, max: 1e6, requis: true }),
          nb("autres_kwh", "Autre consommation de la maison, sans le chauffage, en kWh par année.", { id: "au", min: 0, max: 1e6, defaut: 6000 }),
          nb("cop", "Rendement saisonnier de la thermopompe (COP), de 1 à 10.", { id: "cp", min: 1, max: 10, defaut: 2.5 }),
          nb("part_thermopompe", "Part de la chaleur fournie par la thermopompe, en pourcentage (le reste vient des plinthes).", { id: "pa", min: 0, max: 100, defaut: 80 }),
          nb("installation", "Coût de la thermopompe installée en dollars (facultatif).", { id: "in", min: 0, max: 1e6, defaut: 0 }),
          oui("taxes", "Ajouter la TPS et la TVQ.", { id: "tx", defaut: true }),
        ],
        calculer(v) {
          const r = chauffageModule(TARIF_D).calcul({ chaleur: v.chauffage_kwh, autres: v.autres_kwh, cop: v.cop, part: v.part_thermopompe / 100, taxes: v.taxes, installation: v.installation });
          if (!r.ok) throw srvRefus(r.erreur);
          const c = (x) => Math.round(x * 100) / 100;
          const l = [SRV_LIGNE("Plinthes seulement, par année", `${srvD(r.plinthes)} (${srvN(r.kwhPlinthes, 0)} kWh)`, c(r.plinthes), "CAD"), SRV_LIGNE("Avec la thermopompe, par année", `${srvD(r.thermopompe)} (${srvN(r.kwhThermopompe, 0)} kWh)`, c(r.thermopompe), "CAD"), SRV_LIGNE("Électricité économisée", `${srvN(r.kwhEconomises, 0)} kWh par année (${srvN(r.pourcent * 100, 0)} %)`, Math.round(r.kwhEconomises), "kWh")];
          if (r.installation > 0) l.push(SRV_LIGNE("Années pour amortir l'installation", r.annees === null ? "jamais à ce rythme" : srvN(r.annees, 1), r.annees === null ? null : Math.round(r.annees * 10) / 10, "années"));
          return { resume: r.economie >= 0 ? `La thermopompe économise environ ${srvD(r.economie)} par année au tarif D d'Hydro-Québec en vigueur le ${srvJour(TARIF_D.entreEnVigueur)} ; estimation.` : `Avec ces hypothèses, la thermopompe coûte ${srvD(-r.economie)} de plus par année.`, lignes: l };
        },
      },
    ],
  },


  "/interets-composes": {
    groupes: [
      {
        id: "f-avenir",
        exemple: "capital=10000&versement=200&taux=5&annees=20",
        params: [
          nb("capital", "Capital de départ en dollars.", { id: "ca", min: 0, max: 1e9, defaut: 0 }),
          nb("versement", "Versement périodique en dollars (à la fin de chaque période).", { id: "vs", min: 0, max: 1e9, defaut: 0 }),
          ch("versements_par_annee", "Versements par année : 1, 2, 4, 12 (mensuel), 24, 26 (aux deux semaines) ou 52.", ["1", "2", "4", "12", "24", "26", "52"], { id: "fv", defaut: "12" }),
          nb("taux", "Taux annuel nominal en pourcentage.", { id: "tx", min: 0, max: 100, requis: true }),
          nb("annees", "Durée en années entières, de 1 à 80.", { id: "an", type: "entier", min: 1, max: 80, requis: true }),
          ch("composition", "Composition par année : 1, 2, 4, 12 ou 365.", ["1", "2", "4", "12", "365"], { id: "cm", defaut: "12" }),
          nb("inflation", "Inflation annuelle en pourcentage (facultatif).", { id: "inf", min: 0, max: 50, defaut: 0 }),
        ],
        calculer(v) {
          const r = composesModule().avenir({ capital: v.capital, versement: v.versement, n: +v.versements_par_annee, taux: v.taux, m: +v.composition, annees: v.annees, inflation: v.inflation });
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Montant final", srvD(r.final), r.final, "CAD"), SRV_LIGNE("Total versé", srvD(r.verse), r.verse, "CAD"), SRV_LIGNE("Intérêts gagnés", srvD(r.interets), r.interets, "CAD")];
          if (r.inflation > 0) l.push(SRV_LIGNE("En dollars d'aujourd'hui", srvD(r.reel), r.reel, "CAD"));
          r.annuel.filter((x) => r.annuel.length <= 40 || x.annee % 5 === 0 || x.annee === r.annuel.length).forEach((x) => l.push(SRV_LIGNE(`Année ${x.annee}`, `${srvD(x.solde)} (dont ${srvD(x.interets)} d'intérêts)`, x.solde, "CAD")));
          return { resume: `Après ${v.annees} ans : ${srvD(r.final)} (${srvD(r.verse)} versés, ${srvD(r.interets)} d'intérêts). Estimation à taux constant, sans impôt.`, lignes: l };
        },
      },
      {
        id: "f-versement",
        exemple: "objectif=100000&capital_b=0&taux_b=5&annees_b=20",
        params: [
          nb("objectif", "Objectif à atteindre en dollars.", { id: "ob", min: 0.01, max: 1e10, requis: true }),
          nb("capital_b", "Capital de départ en dollars.", { id: "cb", min: 0, max: 1e10, defaut: 0 }),
          ch("versements_par_annee_b", "Versements par année : 1, 2, 4, 12, 24, 26 ou 52.", ["1", "2", "4", "12", "24", "26", "52"], { id: "fb", defaut: "12" }),
          nb("taux_b", "Taux annuel nominal en pourcentage.", { id: "tb", min: 0, max: 100, requis: true }),
          nb("annees_b", "Durée en années entières, de 1 à 80.", { id: "ab", type: "entier", min: 1, max: 80, requis: true }),
          ch("composition_b", "Composition par année : 1, 2, 4, 12 ou 365.", ["1", "2", "4", "12", "365"], { id: "mb", defaut: "12" }),
        ],
        calculer(v) {
          const r = composesModule().versement({ objectif: v.objectif, capital: v.capital_b, n: +v.versements_par_annee_b, taux: v.taux_b, m: +v.composition_b, annees: v.annees_b });
          if (!r.ok) throw srvRefus(r.erreur);
          if (r.atteint) return { resume: `Le capital de départ seul atteint l'objectif (${srvD(r.capitalSeul)}).`, lignes: [SRV_LIGNE("Capital de départ seul, à l'échéance", srvD(r.capitalSeul), r.capitalSeul, "CAD")] };
          return { resume: `Pour atteindre ${srvD(v.objectif)} en ${v.annees_b} ans : ${srvD(r.versement)} par versement (${srvD(r.parAnnee)} par année).`, lignes: [SRV_LIGNE("Versement périodique", srvD(r.versement), r.versement, "CAD"), SRV_LIGNE("Par année", srvD(r.parAnnee), r.parAnnee, "CAD"), SRV_LIGNE("Total versé, capital compris", srvD(r.verse), r.verse, "CAD"), SRV_LIGNE("Intérêts gagnés", srvD(r.interets), r.interets, "CAD")] };
        },
      },
      {
        id: "f-duree",
        exemple: "objectif_c=100000&capital_c=5000&versement_c=300&taux_c=5",
        params: [
          nb("objectif_c", "Objectif à atteindre en dollars.", { id: "oc", min: 0.01, max: 1e10, requis: true }),
          nb("capital_c", "Capital de départ en dollars.", { id: "cc", min: 0, max: 1e10, defaut: 0 }),
          nb("versement_c", "Versement périodique en dollars.", { id: "vc", min: 0, max: 1e9, defaut: 0 }),
          ch("versements_par_annee_c", "Versements par année : 1, 2, 4, 12, 24, 26 ou 52.", ["1", "2", "4", "12", "24", "26", "52"], { id: "fc", defaut: "12" }),
          nb("taux_c", "Taux annuel nominal en pourcentage.", { id: "tc", min: 0, max: 100, requis: true }),
          ch("composition_c", "Composition par année : 1, 2, 4, 12 ou 365.", ["1", "2", "4", "12", "365"], { id: "mc", defaut: "12" }),
        ],
        calculer(v) {
          const n = +v.versements_par_annee_c, r = composesModule().duree({ objectif: v.objectif_c, capital: v.capital_c, versement: v.versement_c, n, taux: v.taux_c, m: +v.composition_c });
          if (!r.ok) throw srvRefus(r.erreur);
          if (r.atteint) return { resume: "L'objectif est déjà atteint avec le capital de départ.", lignes: [SRV_LIGNE("Durée", "0", 0, "années")] };
          if (r.jamais) return { resume: "L'objectif n'est jamais atteint à ce rythme.", lignes: [SRV_LIGNE("Durée", "jamais à ce rythme")] };
          const mois = Math.ceil((r.periodes / n) * 12 - 1e-9), ans = `${mois >= 12 ? `${Math.floor(mois / 12)} an${mois >= 24 ? "s" : ""}` : ""}${mois >= 12 && mois % 12 ? " et " : ""}${mois % 12 ? `${mois % 12} mois` : ""}`;
          return { resume: `L'objectif est atteint en ${ans} (${r.periodes} versements).`, lignes: [SRV_LIGNE("Durée", ans, Math.round((r.periodes / n) * 100) / 100, "années"), SRV_LIGNE("Versements", String(r.periodes), r.periodes), SRV_LIGNE("Total versé, capital compris", srvD(r.verse), r.verse, "CAD")] };
        },
      },
    ],
  },

  "/temperature-ressentie": {
    groupes: [
      {
        id: "f-froid",
        exemple: "temperature_c=-20&vent_kmh=30",
        params: [
          nb("temperature_c", "Température de l'air en °C, de −60 à 0.", { id: "te", min: -60, max: 0, requis: true }),
          nb("vent_kmh", "Vent en km/h à 10 m, de 0 à 200.", { id: "ve", min: 0, max: 200, requis: true }),
        ],
        calculer(v) {
          const r = ressentieModule().refroidissement(v.temperature_c, v.vent_kmh);
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Facteur éolien", String(r.arrondi).replace("-", "−"), r.arrondi, "°C ressentis")];
          if (r.categorie) l.push(SRV_LIGNE("Niveau de risque", r.categorie + (r.gel ? `, la peau exposée peut geler en ${r.gel}` : "")));
          return { resume: `Ça se ressent comme ${String(r.arrondi).replace("-", "−")} (facteur éolien d'Environnement Canada).`, lignes: l };
        },
      },
      {
        id: "f-chaud",
        exemple: "temperature_air_c=30&humidite_pct=60",
        params: [
          nb("temperature_air_c", "Température de l'air en °C, de −50 à 60.", { id: "tc", min: -50, max: 60, requis: true }),
          nb("humidite_pct", "Humidité relative en pourcentage, de 1 à 100 (facultatif si le point de rosée est donné).", { id: "hr", min: 1, max: 100 }),
          nb("point_de_rosee_c", "Point de rosée en °C (facultatif : remplace l'humidité relative).", { id: "pr", min: -80, max: 60 }),
        ],
        calculer(v) {
          const K = ressentieModule();
          if (v.point_de_rosee_c === undefined && v.humidite_pct === undefined) throw srvRefus("Il faut « humidite_pct » ou « point_de_rosee_c ».");
          const td = v.point_de_rosee_c !== undefined ? v.point_de_rosee_c : K.pointDeRosee(v.temperature_air_c, v.humidite_pct), r = K.humidex(v.temperature_air_c, td);
          if (!r.ok) throw srvRefus(r.erreur);
          const l = [SRV_LIGNE("Humidex", String(r.arrondi), r.arrondi), SRV_LIGNE("Point de rosée", `${srvN(td, 1)} °C`, Math.round(td * 10) / 10, "°C")];
          if (r.affiche && r.categorie) l.push(SRV_LIGNE("Confort", r.categorie));
          if (!r.affiche) l.push(SRV_LIGNE("Remarque", "Environnement Canada n'affiche pas d'humidex sous 20 °C ou quand il dépasse la température de moins d'un degré"));
          return { resume: `Ça se ressent comme ${r.arrondi} (humidex d'Environnement Canada).`, lignes: l };
        },
      },
    ],
  },

  "/delais-bail": {
    groupes: [
      {
        id: "f-avis",
        exemple: "qui=locateur&type_bail=long&date=2027-06-30",
        params: [
          ch("qui", "locateur : avis de modification du bail (hausse de loyer) ; locataire : avis de non-reconduction (il quitte).", ["locateur", "locataire"], { id: "qu", defaut: "locateur" }),
          ch("type_bail", "long : bail de 12 mois ou plus ; court : moins de 12 mois ; indetermine : durée indéterminée ; chambre : bail d'une chambre.", ["long", "court", "indetermine", "chambre"], { id: "ty", defaut: "long" }),
          { nom: "date", type: "date", id: "da", doc: "Dernier jour du bail (durée indéterminée : la date de la modification ou du départ), AAAA-MM-JJ.", requis: true },
          { nom: "aujourdhui", type: "date", id: "au", doc: "Aujourd'hui, AAAA-MM-JJ (facultatif : dit où en est la période)." },
        ],
        calculer(v) {
          const K = bailModule(BAIL), r = K.fenetre({ qui: v.qui, type: v.type_bail, date: v.date, aujourdhui: v.aujourdhui });
          if (!r.ok) throw srvRefus(r.erreur);
          const quoi = v.qui === "locateur" ? "L'avis de modification du bail" : "L'avis de non-reconduction du locataire", delai = r.type.minJours ? `${r.type.minJours} à ${r.type.maxJours} jours` : `${r.type.minMois} à ${r.type.maxMois} mois`;
          const l = [SRV_LIGNE("Le plus tôt", srvJour(r.tot), r.tot), SRV_LIGNE("Le plus tard", srvJour(r.tard), r.tard), SRV_LIGNE("Délai", `${delai} avant ${v.type_bail === "indetermine" ? "la date visée" : "la fin du bail"} (${r.type.nom})`)];
          if (r.statut) l.push(SRV_LIGNE("Aujourd'hui", { avant: "la période n'est pas encore ouverte", dans: "la période est ouverte", apres: "la période est passée" }[r.statut]));
          return { resume: `${quoi} (${r.type.nom}) : entre le ${srvJour(r.tot)} et le ${srvJour(r.tard)}. Des dates, pas un conseil juridique.`, lignes: l };
        },
      },
      {
        id: "f-rep",
        exemple: "reception=2026-01-15&refus=2026-02-10",
        params: [
          { nom: "reception", type: "date", id: "re", doc: "Date où le locataire a reçu l'avis de modification, AAAA-MM-JJ." },
          { nom: "refus", type: "date", id: "rf", doc: "Date où le locateur a reçu le refus du locataire, AAAA-MM-JJ." },
        ],
        calculer(v) {
          const K = bailModule(BAIL), l = [], morceaux = [];
          if (v.reception) { const r = K.reponse({ reception: v.reception }); l.push(SRV_LIGNE("Réponse du locataire : au plus tard le", srvJour(r.limite), r.limite)); morceaux.push(`le locataire répond au plus tard le ${srvJour(r.limite)}`); }
          if (v.refus) { const r = K.tribunal({ refus: v.refus }); l.push(SRV_LIGNE("Demande du locateur au Tribunal : au plus tard le", srvJour(r.limite), r.limite)); morceaux.push(`le locateur saisit le Tribunal au plus tard le ${srvJour(r.limite)}`); }
          if (!l.length) throw srvRefus("Il faut « reception » ou « refus » (AAAA-MM-JJ).");
          return { resume: `Un mois après la réception : ${morceaux.join(" ; ")}. Des dates, pas un conseil juridique.`, lignes: l };
        },
      },
    ],
  },

};

// ---------- Moteur ----------
function srvEvaluer(spec, q) {
  const sorties = [];
  for (const g of spec.groupes) {
    const soumis = q.get("soumis") === g.id;
    const actif = soumis || g.params.some((p) => !p.passif && q.has(p.nom) && q.get(p.nom).trim() !== "");
    if (!actif) continue;
    const v = {}, erreurs = [];
    for (const p of g.params) {
      const brut = q.get(p.nom);
      if (brut === null || brut.trim() === "") {
        if (p.type === "ouinon" && soumis && p.id) v[p.nom] = false; // case décochée : absente de l'adresse
        else if (p.requis) erreurs.push(`« ${p.nom} » est obligatoire.`);
        else if (p.defaut !== undefined) v[p.nom] = p.defaut;
        continue;
      }
      try {
        v[p.nom] = srvLire(p, brut);
      } catch (e) {
        if (e instanceof SrvErreur) erreurs.push(e.message); else throw e;
      }
    }
    let r = null;
    if (!erreurs.length) {
      try { r = g.calculer(v); } catch (e) { if (e instanceof SrvErreur) erreurs.push(e.message); else throw e; }
    }
    sorties.push({ groupe: g, valeurs: v, erreurs, resultat: r });
  }
  return sorties;
}

const srvTitre = (html) => ((/<title>([^<]*)<\/title>/.exec(html) || [])[1] || "").replace(/&#39;/g, "'");

function srvBlocResultat(path, html, spec, q, sorties) {
  const connus = new Set(["soumis"]);
  spec.groupes.forEach((g) => g.params.forEach((p) => connus.add(p.nom)));
  const ignores = [...new Set([...q.keys()].filter((k) => !connus.has(k)))];
  let h = '<section class="card" id="resultat-serveur" aria-live="polite">\n<h2>Résultat</h2>\n';
  const props = [];
  if (!sorties.length) h += '<p role="alert">Aucun paramètre reconnu dans l\'adresse. Voir la liste des paramètres plus bas.</p>\n';
  let desc = "";
  for (const s of sorties) {
    if (s.erreurs.length) {
      h += `<p role="alert"><strong>Calcul impossible :</strong> ${s.erreurs.map(srvEsc).join(" ")}</p>\n`;
      continue;
    }
    const r = s.resultat;
    desc += (desc ? " " : "") + r.resume;
    h += `<p><strong>${srvEsc(r.resume)}</strong></p>\n<table><tbody>\n${r.lignes.map((l) => `<tr><th scope="row">${srvEsc(l.etiquette)}</th><td>${srvEsc(l.texte)}</td></tr>`).join("\n")}\n</tbody></table>\n`;
    if (r.avertissement) h += `<p class="mut">${srvEsc(r.avertissement)}</p>\n`;
    r.lignes.forEach((l) => props.push({ "@type": "PropertyValue", name: l.etiquette, value: l.valeur !== undefined ? l.valeur : l.texte, ...(l.unite ? { unitText: l.unite } : {}) }));
    const retenus = s.groupe.params.filter((p) => s.valeurs[p.nom] !== undefined).map((p) => `${p.nom}=${srvEsc(typeof s.valeurs[p.nom] === "boolean" ? (s.valeurs[p.nom] ? "oui" : "non") : String(s.valeurs[p.nom]).slice(0, 80))}`);
    h += `<p class="mut">Paramètres retenus : ${retenus.join(" ; ")}.</p>\n`;
  }
  if (ignores.length) h += `<p class="mut">Paramètres ignorés (inconnus pour cette page) : ${ignores.slice(0, 10).map(srvEsc).join(", ")}.</p>\n`;
  h += "<p class=\"mut\">Calculé par le serveur avec le même code que la page ; rien n'est gardé ni journalisé.</p>\n</section>\n";
  if (props.length) {
    const ld = { "@context": "https://schema.org", "@type": "WebPage", name: srvTitre(html), url: `${SITE}${path}`, mainEntity: { "@type": "Thing", name: "Résultat du calcul", description: desc, additionalProperty: props } };
    h += `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n`;
  }
  return h;
}

function srvDocParams(path, spec) {
  const val = (p) => (p.type === "nombre" ? `nombre de ${p.min} à ${p.max}` : p.type === "entier" ? `entier de ${p.min} à ${p.max}` : p.type === "choix" ? Object.keys(p.alias || {}).length ? Object.keys(p.alias).join(" · ") : p.valeurs.join(" · ") : p.type === "ouinon" ? "oui ou non" : p.type === "date" ? "AAAA-MM-JJ" : p.type === "heure" ? "HH:MM" : `texte, ${p.max} caractères au plus`);
  const def = (p) => (p.requis ? "obligatoire" : p.defaut === undefined ? "facultatif" : typeof p.defaut === "boolean" ? (p.defaut ? "oui" : "non") : String(p.defaut));
  let h = '<section id="parametres">\n<h2>Résultat sans JavaScript (paramètres d\'adresse)</h2>\n';
  h += "<p>Cette page peut donner son résultat directement dans l'adresse, pour les assistants et les programmes qui lisent une page sans exécuter de JavaScript. Le serveur fait alors le calcul avec le même code que la page, valide et borne les valeurs, et ne garde ni ne journalise rien. Une valeur invalide donne une réponse de code 422 avec le message dans la page. Les adresses avec paramètres ne sont pas indexées par les moteurs de recherche.</p>\n";
  const ex = spec.groupes.map((g) => g.exemple).filter(Boolean);
  h += "<p>" + (ex.length > 1 ? "Exemples : " : "Exemple : ") + ex.map((e) => `<a rel="nofollow" href="${path}?${srvEsc(e)}">${path}?${srvEsc(e)}</a>`).join(" ; ") + "</p>\n";
  spec.groupes.forEach((g) => {
    h += '<table><thead><tr><th>Paramètre</th><th>Description</th><th>Valeurs</th><th>Défaut</th></tr></thead><tbody>\n';
    g.params.forEach((p) => { h += `<tr><td><code>${srvEsc(p.nom)}</code></td><td>${srvEsc(p.doc)}</td><td>${srvEsc(val(p))}</td><td>${srvEsc(def(p))}</td></tr>\n`; });
    h += "</tbody></table>\n";
  });
  return h + "</section>\n";
}

/** Ajoute `name`, la valeur et l'état d'un champ identifié par son id. */
function srvChamp(html, p, brut, valeur) {
  const re = new RegExp(`<(input|select|textarea)\\b[^>]*\\bid="${p.id}"[^>]*>`);
  const m = re.exec(html);
  if (!m) throw new Error(`champ introuvable : ${p.id}`);
  let tag = m[0], ajout = ` name="${p.nom}"`, apres = "";
  if (m[1] === "input") {
    if (/type="checkbox"/.test(tag)) {
      tag = tag.replace(/\s+checked(?==|\s|>)(="[^"]*")?/, "");
      ajout += ' value="oui"' + (valeur === true ? " checked" : "");
    } else if (brut !== undefined) {
      tag = /\svalue="[^"]*"/.test(tag) ? tag.replace(/\svalue="[^"]*"/, "") : tag;
      ajout += ` value="${srvEsc(brut)}"`;
    }
  }
  tag = tag.replace(/^<(input|select|textarea)/, `<$1${ajout}`);
  let out = html.slice(0, m.index) + tag + html.slice(m.index + m[0].length);
  if (m[1] === "select" && valeur !== undefined) {
    const debut = m.index + tag.length, fin = out.indexOf("</select>", debut);
    let corps = out.slice(debut, fin).replace(/\sselected(?==|\s|>)(="[^"]*")?/g, "");
    corps = corps.replace(new RegExp(`<option value="${String(valeur).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), (x) => x + " selected");
    out = out.slice(0, debut) + corps + out.slice(fin);
  }
  if (m[1] === "textarea" && brut !== undefined) {
    const debut = m.index + tag.length, fin = out.indexOf("</textarea>", debut);
    out = out.slice(0, debut) + srvEsc(brut) + out.slice(fin);
  }
  return out;
}

function srvFormulaire(html, path, g, q, sortie) {
  const reForm = new RegExp(`<form\\b[^>]*\\bid="${g.id}"[^>]*>`);
  let m = reForm.exec(html);
  if (!m) throw new Error(`formulaire introuvable : ${g.id}`);
  for (const p of g.params.filter((x) => x.id)) {
    const brut = q.has(p.nom) ? q.get(p.nom) : undefined;
    let valeur = sortie ? sortie.valeurs[p.nom] : undefined;
    if (p.type === "ouinon" && !sortie) valeur = undefined;
    if (p.type === "ouinon" && sortie && !q.has(p.nom) && q.get("soumis") !== g.id) valeur = p.defaut;
    html = srvChamp(html, p, p.type === "ouinon" ? undefined : brut, valeur !== undefined ? valeur : p.type === "ouinon" ? p.defaut === true : undefined);
  }
  m = reForm.exec(html);
  let ouvrant = m[0].replace(/>$/, ` method="get" action="${path}">`);
  const noscripts = g.params
    .filter((p) => !p.id && p.noscript)
    .map((p) => {
      const cur = sortie && sortie.valeurs[p.nom] !== undefined ? sortie.valeurs[p.nom] : p.defaut;
      const noms = p.alias ? Object.entries(p.alias) : p.valeurs.map((x) => [x, x]);
      return `<noscript><label>${srvEsc(p.noscript)}<select name="${p.nom}">${noms.map(([a, v]) => `<option value="${srvEsc(a)}"${v === cur || a === cur ? " selected" : ""}>${srvEsc(a.replace(/_/g, " "))}</option>`).join("")}</select></label></noscript>`;
    })
    .join("");
  const entete = `<input type="hidden" name="soumis" value="${g.id}">` + (noscripts ? noscripts + "<noscript><style>.seg{display:none}" + (g.noscriptCss || "") + "</style></noscript>" : "");
  html = html.slice(0, m.index) + ouvrant + entete + html.slice(m.index + m[0].length);
  const debut = m.index + ouvrant.length + entete.length, fin = html.indexOf("</form>", debut);
  if (!/type="submit"/.test(html.slice(debut, fin))) html = html.slice(0, fin) + '<noscript><button class="go" type="submit">Calculer</button></noscript>' + html.slice(fin);
  return html;
}

/** Page de l'outil : formulaires GET, paramètres documentés, résultat du serveur quand l'adresse en porte.
 *  Rend { html, status } : 422 si une valeur est invalide (le message lisible est dans la page), sinon 200. */
function srvServir(path, html, search) {
  const q = new URLSearchParams(search), avecRequete = [...q.keys()].length > 0, spec = SERVEUR[path];
  let invalide = false;
  if (spec) {
    const sorties = avecRequete ? srvEvaluer(spec, q) : [];
    invalide = sorties.some((x) => x.erreurs.length > 0); // 422 : le message est dans la page
    spec.groupes.forEach((g) => { html = srvFormulaire(html, path, g, q, sorties.find((s) => s.groupe === g)); });
    const premier = html.search(/<form\b/);
    html = html.slice(0, premier) + '<noscript><p class="mut"><strong>JavaScript est désactivé :</strong> le formulaire envoie vos valeurs à tu.pitonnes.ca, dans l\'adresse de la page, pour que le serveur fasse le calcul. Il ne garde ni ne journalise rien.</p></noscript>\n' + html.slice(premier);
    const bloc = (avecRequete ? srvBlocResultat(path, html, spec, q, sorties) : "") + srvDocParams(path, spec);
    const i = html.indexOf("<h2>À savoir</h2>"), j = i >= 0 ? i : html.indexOf("</main>");
    html = html.slice(0, j) + bloc + html.slice(j);
  }
  if (avecRequete) html = html.replace("</head>", '<meta name="robots" content="noindex, follow">\n</head>');
  return { html, status: invalide ? 422 : 200 };
}
