# Mise à jour annuelle des tables de tu.pitonnes.ca

Des fichiers de chiffres changent chaque année, et personne ne devrait avoir à y penser :

| Table | Fichier | Quand | Sources |
|---|---|---|---|
| Impôt, cotisations (`/impots`, `/salaire-net`, `/reer`) | `../impots-tables.js` | janvier | jeu de données ouvert **MashxLabz/canada-tax-data** (CC BY 4.0), recoupé avec l'ARC (page des paliers, T4127, T4032 de janvier, taux de l'AE et du RPC) et Finances Québec (paramètres du régime d'imposition) |
| Tarif D d'Hydro-Québec (`/electricite`, `/voiture-electrique`) | `../tarif-electricite.js` | 1er avril | deux documents d'Hydro-Québec qui doivent concorder : la grille des tarifs et le texte des tarifs (article 2.5) |
| Droits de mutation (`/taxe-de-bienvenue`) | `../bienvenue-tables.js` | janvier | Québec.ca (seuils de base de l'exercice), la Ville de Montréal (sa grille : ses deux premiers seuils sont ceux de la province), l'avis de juillet de Québec.ca (taux d'indexation de la Gazette officielle et nouveaux seuils du prochain exercice), l'annonce du crédit d'impôt pour l'accès à la propriété |
| CELI et CELIAPP (`/celi`) | `../celi-tables.js` | janvier | trois pages de l'ARC : le tableau des plafonds depuis 2009, la page « calculer vos droits » (le plafond de l'année dit autrement), la page du CELIAPP (8 000 $, report de 8 000 $, plafond à vie de 40 000 $) ; les plafonds passés ne peuvent pas changer |
| Frais de garde (`/frais-de-garde`) | `../garde-tables.js` | janvier | guide des mesures fiscales du CFFP (Université de Sherbrooke : le barème de l'année précédente et de l'année courante), recoupé avec la table, avec le taux d'indexation de Retraite Québec (chaque seuil et chaque plafond à 5 $ près) et avec Québec.ca pour le tarif quotidien des CPE |
| Pourcentages du TAL (`/loyer`) | `../tal-tables.js` | janvier | la page des pourcentages du TAL (deux colonnes : année précédente et année), recoupée avec l'avis de janvier 2026 repris par Québec.ca (adresse propre à l'année : non lu après 2026, dit dans « non recoupés ») ; la colonne de l'année précédente est la table actuelle |
| RQAP (`/rqap`) | `../rqap-tables.js` | janvier | trois pages de Québec.ca (taux et cotisations maximales, revenu maximal assurable, tableau des régimes) ; chaque cotisation maximale publiée = taux × revenu maximal, au sou près ; taux et maximum = ceux de la table d'impôt (autre source) |
| Assurance-emploi (`/assurance-emploi`) | `../ae-tables.js` | janvier | Service Canada (55 %, maximum assurable, prestation maximale) recoupé avec la page des cotisations d'AE de l'ARC et la table d'impôt ; prestation maximale = 55 % × maximum ÷ 52 à 1 $ près |
| Allocations pour enfants (`/allocations-enfants`) | `../enfants-tables.js` | **juillet** (nouvelle période de versement) | ACE : page de l'ARC (réduction fixe au second seuil = taux × écart des seuils, pour 1 à 4 enfants) ; Allocation famille : Retraite Québec et guide du CFFP (mêmes montants ; seuils du CFFP seulement), maximum et minimum = ceux de l'an dernier indexés du taux officiel à 1 $ près |
| TPS et TVQ, maison neuve (`/remboursement-maison-neuve`) | `../maison-neuve-tables.js` | janvier (relecture) | des règles de loi : les pages de l'ARC et de Finances Québec sont relues et **toute différence avec la table est refusée** (une règle qui change est une décision, pas une mise à jour) ; l'exemple de l'ARC (1,25 M$ → 25 000 $) doit se retrouver avec la formule |
| Vacances et jours fériés (`/vacances-feries`) | `../vacances-tables.js` | janvier (relecture) | des règles de loi : trois pages de la CNESST (le tableau des vacances annuelles et l'année de référence, la liste des huit jours fériés, la paie d'un jour férié = 1/20 des 4 dernières semaines) sont relues et **toute différence avec la table est refusée** ; les dates des jours fériés sont calculées (Pâques, lundis) et vérifiées par des dates connues (`test-tables-lot3.mjs`) ; la Loi sur les normes du travail (LégisQuébec) refuse les robots : non lue |
| Règles du prêt hypothécaire (`/capacite-emprunt`) | `../emprunt-tables.js` | janvier (relecture) | des règles fédérales : la page du BSIF (taux minimal de qualification : taux du contrat + 2 points ou 5,25 %), les critères de la SCHL (ABD 39 %, ATD 44 %, prix assurable de moins de 1,5 M$, mise de fonds de 5 % puis 10 %), le tableau des primes de la SCHL et la page de l'ACFC (mise de fonds minimale par tranche de prix, 20 % à partir de 1,5 M$) sont relus et **toute différence avec la table est refusée** (une règle qui change est une décision, pas une mise à jour) ; l'amortissement maximal et la prime majorée à 30 ans ne sont pas lus |
| Délais d'un bail (`/delais-bail`) | `../bail-tables.js` | janvier (relecture) | des règles du Code civil (art. 1942, 1945, 1947) : l'avis TAL-819 du Tribunal (le tableau des délais par type de bail, chambre comprise, PDF), les questions et réponses du TAL (PDF : un mois, l'exemple du 15 janvier au 15 février) et Éducaloi (mêmes délais, exemples de dates, avis du locataire qui quitte) sont relus et **toute différence avec la table est refusée** ; LégisQuébec refuse les robots : non lu |

## Comment ça marche

```
Cronicle (déclenche, ne travaille pas)
   └─ script sur la console (clé SSH à commande forcée) ──► gh workflow run maj-tables.yml  (appliquer=true)
        └─ GitHub Actions : maj.mjs  → lit les sources → propose une table → CONTRÔLE → écrit (ou refuse)
             → lastmod.mjs + TOUS les test*.mjs → commit sur master → apply.yml (plan frais, barrière anti-destruction)
   └─ le script télécharge le rapport (artefact) et envoie le message ntfy (alertes) ; Cronicle est rouge si le job l'est
```

Pas de PR : le job écrit directement sur master (dépôt privé sans protection de branche ; « créer des PR » est désactivé pour
Actions) **après** avoir exécuté tous les tests ; le commit et le résumé du job contiennent le rapport complet. Il lance
`apply.yml` par dispatch (un push fait avec le `GITHUB_TOKEN` ne déclenche pas d'autre workflow) et attend son résultat.

## Les contrôles (rien n'est écrit si un seul échoue)

1. **Le jeu de données** : bonne année, `verified` récent (≤ 200 jours) et pas dans le futur, licence CC BY.
2. **Cohérence** : paliers croissants (seuils et taux), même nombre de paliers que l'an dernier, **taux inchangés** (un taux qui
   change = écart suspect, à confirmer), seuils indexés de 0 à 6 %, montants personnels dans une fenêtre de −10 % / +15 %,
   cotisations et maximums dans des fenêtres raisonnables, abattement du Québec inchangé.
3. **Recoupement avec les documents officiels**, chiffre par chiffre : paliers de chaque province et du fédéral (page des paliers
   de l'ARC, puis T4032 de janvier de chaque province), montants personnels (T4127 ; pour une province qui a changé en cours
   d'année, comme Terre-Neuve, la moyenne de janvier et de juillet), montant personnel fédéral (indexation du T4127), surtaxe de
   l'Ontario, taux et maximum de l'AE (Québec compris), RPC, paliers et montant personnel du Québec (Finances Québec). Hydro-Québec :
   la grille et le texte des tarifs donnent les **mêmes trois chiffres**, et la colonne « année précédente » de la grille est la
   table actuelle. Taxe de bienvenue : les seuils de Québec.ca et ceux de Montréal concordent, les seuils du prochain exercice sont
   ceux de l'indexation publiée à la Gazette, et le crédit annoncé est celui de la table. CELI : le tableau et la page « calculer vos
   droits » donnent le même plafond, **aucun plafond passé ne change**, et un nouveau plafond est arrondi au 500 $ et monte de 0 à 1 000 $.
   Frais de garde : la colonne de l'année précédente du guide est la table actuelle, **aucun taux ne change**, et chaque seuil et chaque
   plafond est celui de l'an dernier indexé du taux officiel, à 5 $ près.
4. **Les tests** : `test-tables.mjs` (propriétés valables pour toute année : paliers, seconde implémentation de l'impôt comparée à
   celle de la page, continuité, taux marginaux, cotisations, tarif) puis tous les `test*.mjs`. Les cas chiffrés à la main pour
   2026 sont ignorés pour une autre année (`test.mjs`, `test-sansjs.mjs`).
5. **L'apply** : plan frais et barrière contre les destructions (`apply.yml`).

Résultats : `inchange` (rien à faire), `maj` (écrit, publié, déployé), `refuse` (écart suspect : alerte, rien n'a changé),
`erreur` (source illisible : alerte, rien n'a changé). Le rapport dit aussi **ce qui n'a pas pu être recoupé** (RRQ, RQAP, RPC2,
taux du Québec : un seul document lisible) ; ces champs ne sont protégés que par les fenêtres de plausibilité.

### Un calendrier qui n'est pas celui de janvier

Les allocations pour enfants changent en **juillet** : la période de versement va de juillet à juin (`anneeDefaut` de `enfants.mjs` donne l'année de
la période en cours : avant juillet, celle de l'année précédente). Il faut donc un événement Cronicle de plus, en juillet (voir « Mise en service »).
Entre-temps, une exécution de janvier ou d'avril répond « inchangé » pour cette table.

### Ce qui n'est pas recoupé, et pourquoi on le dit

Un contrôle qui ne peut pas être fait est écrit dans le rapport (« Non recoupés »), pas passé sous silence. Les paliers du crédit pour frais
de garde n'ont qu'une source lisible (le guide du CFFP), car le barème officiel est chez Revenu Québec ; ils sont protégés par la table
actuelle, par le taux d'indexation de Retraite Québec et par des fenêtres de plausibilité. Une **coquille de la source** (le guide du CFFP
de 2026 écrit 112 290 $ à la fin d'une ligne dont la suivante commence à 122 290 $) est corrigée d'après la ligne voisine et signalée
dans les avertissements.

### Pourquoi pas Revenu Québec ?

Revenu Québec renvoie une barrière anti-robot (HTTP 403 ou page « Veuillez patienter ») aux programmes. On **ne la contourne pas**
(le programme se présente honnêtement, `telepitpit-maj/1.0`, jamais en faux navigateur). Le Québec est donc recoupé avec
**Finances Québec** (le document officiel d'où vient l'indexation, adresse stable par année, PDF lisible), et la TP-1015.F n'est pas
lue. Si Revenu Québec autorise un accès automatisé, il suffira d'ajouter un analyseur dans `impots.mjs`.

### Écarts acceptés

Quand deux documents officiels se contredisent (cas du Manitoba en 2026 : la page des paliers de l'ARC dit 47 564 $ / 101 200 $,
le T4032-MB de janvier et le jeu de données disent 47 000 $ / 100 000 $), le job **refuse** et alerte, tant que `ecarts-acceptes.json`
ne contient pas une entrée `{ annee, champ, raison, avertissement }` pour cette année et ce champ. Une entrée ne vaut que pour
son année : l'an prochain, la question est reposée. L'`avertissement` s'affiche sur la page de la province.

## À la main

```sh
# Essai à blanc sur les documents enregistrés (maj/fixtures/), sans réseau : doit répondre « inchange »
node live/workers/telepitpit/maj/maj.mjs impots --annee=2026 --date=2026-11-12 --fixtures=live/workers/telepitpit/maj/fixtures
# Essai à blanc sur le réseau (python3 avec pypdf et cryptography pour les PDF)
node live/workers/telepitpit/maj/maj.mjs impots            # ou : electricite, bienvenue, celi, garde, tal, rqap, ae, enfants, maison, vacances, emprunt, bail
# Écrire (si les contrôles passent), puis régénérer les dates et tester
node live/workers/telepitpit/maj/maj.mjs impots --ecrire && node live/workers/telepitpit/lastmod.mjs && for t in live/workers/telepitpit/test*.mjs; do node $t || break; done
# Depuis GitHub : Actions > maj-tables > Run workflow (appliquer=false : rapport seulement)
```

Codes de retour de `maj.mjs` : 0 = rien à changer ou prêt, 2 = refusé, 1 = erreur. `fixtures/` contient des copies réelles des
documents de 2026 : à rafraîchir si l'ARC ou Hydro-Québec changent leur mise en page (les tests le diront, et le job aussi :
une page illisible = erreur, jamais un passage en force).

## Ajouter une table annuelle

Une table = un fichier de données (`xxx-tables.js`) + un module dans `maj/` (modèle : `celi.mjs`) qui exporte `nom`, `fichier`,
`constante`, `principal` (la source sans laquelle on ne fait rien : illisible = « erreur »), `anneeDe`, `anneeDefaut`, `urls`, des
analyseurs `parse…`, `charger` (réseau, avec un lecteur injectable), `depuisDossier` (les copies de `fixtures/`), `candidat`, `controler`
(rend `{ raisons, avertissements, recoupes, nonRecoupes }`) et `ecrire` (le fichier de données, **tel que le fichier en place** : un test
le vérifie). On l'ajoute à `AUTRES` dans `maj.mjs` et au nom d'affichage dans `resume.mjs`, puis des propriétés valables pour toute année
(`test-tables-quebec.mjs`) et des falsifications (`test-maj-quebec.mjs`, modèle). Les fixtures sont des extraits de texte des pages
officielles de novembre 2026, produits avec le même `htmlTexte` que le réseau.

## Mise en service (EN ATTENTE de l'accord de Ludo)

Rien de ce qui suit n'est fait : ce sont des gestes sur des systèmes en direct (clé, Secret, événements, monitor).

1. **Essai à blanc depuis GitHub** : Actions > `maj-tables` > Run workflow (appliquer = false). Lire le résumé du job.
2. **Clé à commande forcée** (un couple par script, comme les autres) : `ssh-keygen -t ed25519 -f cronicle-ssh-maj-tables`, la partie
   publique dans `nixos-iac/hosts/coquille/configuration.nix` avec `command="~/scripts/dispatch-maj-tables.sh",no-port-forwarding,…`,
   la privée dans le Secret `cronicle-ssh-maj-tables` du namespace `cronicle` (créé à la main) et montée dans `k3s-iac/cronicle/deployment.yaml`.
3. **Le script de la console** (`nixos-iac/scripts/dispatch-maj-tables.sh`, sans argument), après un petit correctif de
   `gh-dispatch-lib.sh` (que `dispatch_and_wait` transmette ses arguments supplémentaires à `gh workflow run`, par exemple `-f table=tous`) :

   ```bash
   #!/usr/bin/env bash
   # Forced command des événements Cronicle « Tables telepitpit » : lance cloudflare-iac/maj-tables.yml (tous, appliquer=true),
   # attend, puis envoie le rapport par ntfy. Rouge si le workflow est rouge.
   set -u
   export PATH="$HOME/.local/bin:/run/current-system/sw/bin:/usr/local/bin:/usr/bin:/bin"
   . "$(dirname "$0")/gh-dispatch-lib.sh"
   NTFY_URL="https://ntfy.tptpt.in/alerts"
   repo=ludorl82/cloudflare-iac
   rc=0
   dispatch_and_wait "$repo" maj-tables.yml master -f table=tous -f appliquer=true || rc=1
   id=$(gh run list -R "$repo" --workflow=maj-tables.yml -L 1 --json databaseId -q '.[0].databaseId // 0')
   tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
   if gh run download "$id" -R "$repo" -n rapport-maj-tables -D "$tmp" >/dev/null 2>&1 && [ -s "$tmp/ntfy.txt" ]; then
     curl -fsS -m 15 -X POST "$NTFY_URL" -H "Title: $(cat "$tmp/ntfy-titre.txt")" -H "Priority: $(cat "$tmp/ntfy-priorite.txt")" \
          -H "Tags: $([ "$rc" = 0 ] && echo white_check_mark || echo warning)" --data-binary @"$tmp/ntfy.txt" >/dev/null || echo "ntfy KO" >&2
   else
     curl -fsS -m 15 -X POST "$NTFY_URL" -H "Title: Tables telepitpit : pas de rapport" -H "Priority: high" -H "Tags: warning" \
          -d "Le workflow maj-tables n'a pas laissé de rapport (run $id). Voir https://github.com/$repo/actions" >/dev/null || true
     rc=1
   fi
   exit $rc
   ```
4. **Événements Cronicle** (créés par l'API, `"timing"` toujours explicite, jamais `{}`), fuseau `America/Montreal`, catégorie
   *Maintenance*, `max_children: 1`, `queue: 0`, `retries: 0`, notes = ce fichier :
   - « Tables telepitpit (janvier) » : `timing: {"months":[1],"days":[5],"hours":[6],"minutes":[30]}`
   - « Tables telepitpit (reprise de février) » : `timing: {"months":[2],"days":[5],"hours":[6],"minutes":[30]}`
   - « Tables telepitpit (avril) » : `timing: {"months":[4],"days":[3],"hours":[6],"minutes":[30]}`
   - « Tables telepitpit (reprise de mai) » : `timing: {"months":[5],"days":[3],"hours":[6],"minutes":[30]}`
   - « Tables telepitpit (juillet) » (allocations pour enfants : ARC et Retraite Québec publient en juin et en juillet) : `timing: {"months":[7],"days":[8],"hours":[6],"minutes":[30]}`, avec une reprise `{"months":[8],"days":[8],…}`

   Les reprises sont sans danger : si la première a réussi, la seconde répond « inchangé » (message ntfy de priorité minimale). Une
   alerte « REFUSÉE » en janvier garde donc un mois pour qu'une source soit publiée ou qu'un écart soit tranché (`ecarts-acceptes.json`).
5. **Un message à chaque exécution** (même « rien à changer », priorité minimale) : un message qui manque en janvier ou en avril veut
   dire que Cronicle n'a pas lancé le job. Un monitor Kuma n'ajoute rien à l'échelle d'un an.
