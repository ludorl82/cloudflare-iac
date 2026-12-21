# Serveur MCP de tu.pitonnes.ca

`https://tu.pitonnes.ca/mcp` : serveur MCP distant (Streamable HTTP), **public, sans état, sans
authentification**, servi par le même Worker que les pages. Vingt outils :

| Outil | Ce qu'il fait |
|---|---|
| `calculer_imc` | poids et taille, métrique ou impérial ; rend l'IMC, la catégorie OMS/Santé Canada et un avertissement : ce n'est pas un avis médical |
| `calculer_taxe_de_bienvenue` | droits de mutation selon le prix, la municipalité (Montréal ou tranches de base) et l'exercice ; détail par tranche, crédit estimé pour une première habitation |
| `comparer_voiture_electrique_essence` | coût au 100 km et par année, économie, années pour amortir le surcoût, avec le tarif D d'Hydro-Québec par défaut |
| `comparer_frais_de_garde` | crédit d'impôt du Québec selon le revenu familial, comparé au tarif d'un CPE |
| `calculer_droits_celi` | droits de cotisation au CELI (naissance, arrivée au Canada, passé) ou au CELIAPP |
| `partager_facture` | soldes et minimum de virements entre 2 et 16 personnes |
| `calculer_dates` | âge exact, jours entre deux dates, date plus ou moins N jours, semaines, mois ou années |
| `calculer_augmentation_loyer` | estimation selon la méthode du TAL (avis donnés à compter du 1er janvier 2026) : base, services aux aînés, taxes, assurances, immobilisations |
| `calculer_rqap` | semaines et prestations brutes, régime de base ou particulier, maternité ou paternité |
| `calculer_assurance_emploi` | prestation hebdomadaire de base (55 %), maximum assurable |
| `calculer_allocations_enfants` | Allocation canadienne pour enfants ou Allocation famille du Québec |
| `calculer_remboursement_maison_neuve` | remboursements de TPS (habitation neuve, première habitation) et de TVQ |
| `convertir_heure_reunion` | l'heure d'une réunion dans 1 à 4 autres villes, heure avancée comprise, avec les heures de bureau communes |
| `calculer_vacances_feries` | indemnité de vacances (4 % ou 6 % du salaire brut selon le service continu), paie d'un jour férié (1/20 des 4 dernières semaines) ou jours fériés d'une année (Pâques et lundis calculés) |
| `calculer_capacite_emprunt` | prix d'achat maximal : test de résistance fédéral, ratios ABD 39 % et ATD 44 %, mise de fonds minimale et prime d'assurance prêt hypothécaire |
| `rembourser_carte_de_credit` | durée et intérêts d'une carte de crédit, avec le paiement minimum et, si donné, un paiement fixe |
| `comparer_chauffage_thermopompe_plinthes` | coût annuel du chauffage aux plinthes et avec une thermopompe au tarif D d'Hydro-Québec, économie et années pour amortir |
| `calculer_interets_composes` | valeur future, versement pour atteindre un objectif ou durée pour l'atteindre, intérêts composés (taux nominal, composition et versements à choisir) |
| `calculer_temperature_ressentie` | facteur éolien (froid et vent) ou humidex (chaleur et humidité) avec les formules d'Environnement Canada, niveau de risque ou de confort |
| `calculer_delais_bail` | dates limites d'un bail au Québec : période de l'avis du locateur ou du locataire, réponse du locataire, demande au Tribunal ; des dates, pas un conseil juridique |

Les chiffres annuels (plafonds, seuils, tarifs) sont ceux des tables mises à jour chaque année : voir `maj/README.md`.

## L'ajouter dans Claude

- **Appli Claude (web, bureau, mobile)** : Paramètres → Connecteurs → *Ajouter un connecteur
  personnalisé* → URL `https://tu.pitonnes.ca/mcp`, sans OAuth ni jeton. Puis, dans une
  conversation, activer le connecteur et demander par exemple « Quel est mon IMC ? 70 kg, 170 cm ».
- **Claude Code** : `claude mcp add --transport http telepitpit https://tu.pitonnes.ca/mcp`
- **Tester sans Claude** : `npx @modelcontextprotocol/inspector --cli https://tu.pitonnes.ca/mcp --transport http --method tools/list`
  (ou `--method tools/call --tool-name calculer_imc --tool-arg systeme=metrique --tool-arg poids=70 --tool-arg taille_cm=170`).

## Garde-fous

- Débit : 30 requêtes par minute par IP (binding `MCP_RL`, `workers-telepitpit.tf`) ; au-delà, 429
  avec `Retry-After`. Le compte est par emplacement Cloudflare : un frein, pas une comptabilité.
- Taille : 8 Kio par requête (413 au-delà, même en flux sans `Content-Length`) ; lots de 10 messages au plus.
- Rien n'est gardé ni journalisé : ni stockage, ni `console`, ni journal d'application ; la clé du
  limiteur (l'IP) n'est pas écrite. Un test (`test-mcp.mjs`) échoue si le code du serveur appelle
  la console, un stockage, le réseau ou le cache.
- La CSP des pages est intacte (`connect-src 'none'`) ; les réponses MCP portent leurs propres en-têtes
  (`no-store`, CORS ouvert : l'outil est public et ne lit aucune donnée de l'utilisateur).

## Ajouter un outil du site au serveur

1. Extraire son calcul dans un **module pur** (une fonction fermée sur elle-même, sans DOM), sur le
   modèle de `imc-calcul.js` ; la page l'insère dans son `<script>` avec `${monModule.toString()}`,
   le serveur l'appelle directement : un seul calcul, deux façons de le servir. Concaténer le fichier
   **avant** `index.js` dans `workers-telepitpit.tf` et `assemble.mjs`.
2. Ajouter une entrée à `MCP_OUTILS` dans `mcp-outils.js` : `nom`, `description` (en français, pour un
   modèle : quand l'utiliser, unités, ce qui est rendu), `schema` (JSON Schema) et `executer(args)`
   qui rend `{ texte, donnees }` ou lève `MCP_ERREUR_OUTIL("message")`.
3. Ajouter un test dans `test-mcp.mjs`. Si la page change, `node live/workers/telepitpit/lastmod.mjs`.

Tests : `node live/workers/telepitpit/test-mcp.mjs` (protocole, IMC, page /imc avec DOM simulé).
