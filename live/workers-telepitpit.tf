# tu.pitonnes.ca — la vitrine de la maison-mère des domaines de Ludo, et son
# premier outil : le calculateur d'IMC (tu.pitonnes.ca/imc).
#
# Un Worker qui répond avec du HTML statique (workers/telepitpit/index.js) : ni
# origine, ni cluster, ni cookie, ni journal applicatif. Le calcul se fait dans
# le navigateur ; la CSP du Worker interdit toute connexion sortante.
#
# Le même Worker sert un serveur MCP public, sans état et sans authentification, à
# tu.pitonnes.ca/mcp (mcp.js, mcp-outils.js) : il appelle le MÊME code de calcul que les
# pages (imc-calcul.js). C'est la seule route qui reçoit des POST ; la CSP des pages ne change pas.
#
# La zone n'avait AUCUN enregistrement à l'apex (seulement le routeur et aws ;
# dns.aws retiré le 2026-12-21) : le domaine personnalisé crée lui-même
# l'enregistrement et le certificat de l'apex, sans toucher aux autres noms.
# Aucune application Access ne couvre tu.pitonnes.ca : la page est publique.
#
# Bob et les suggestions d'outils (tu.pitonnes.ca/suggerer, bob-suggestions.js) : un chat qui aide un visiteur
# à préciser l'idée d'un outil, puis envoie un résumé à Ludo dans ntfy. Rien n'est gardé côté serveur.
# Secrets du Worker, posés À LA MAIN (jamais dans git ni dans l'état tofu ; `keep_bindings` les préserve
# d'un apply à l'autre, un upload REMPLACE tout le reste des liaisons) :
#   CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET   le jeton de service Access « bob-chat service token (cerveau) »
#                      (access-cerveau.tf), le MÊME que celui du Worker bob-chat : il ouvre POST /v1/chat/completions de
#                      cerveau.tptpt.net, le cerveau de Bob (qwen4 sur bob). Rien d'autre.
#   NTFY_URL           racine du serveur ntfy : https://ntfy.tptpt.net (POST / hors Canada : exception de rulesets.tf)
#   NTFY_TOKEN         jeton ntfy en ÉCRITURE SEULE sur le sujet des suggestions (pas celui de lyn : un jeton par usage)
#   NTFY_TOPIC         facultatif ; défaut « suggestions-outils »
#   (TURNSTILE_SECRET n'est PAS à la main : il vient du widget « lien-court » de workers-lyn.tf, dont la liste de
#    domaines est déjà tu.pitonnes.ca ; le même widget sert les deux pages.)
# Tant que les secrets manquent, /suggerer répond mais Bob dit qu'il est parti promener le chien.

resource "cloudflare_workers_script" "telepitpit" {
  account_id  = var.account_id
  script_name = "telepitpit"

  # Fichiers concaténés (pas de build) : tables d'impôt et de tarif, vitrine, pige, outils,
  # puis la liste des pages (pages.js, en dernier : routage, vitrine et sitemap en sortent)
  # et ses dates. Voir l'en-tête de chaque fichier.
  # Le placeholder TURNSTILE_SITEKEY de lien-court.js est remplacé par la clé de site (publique) du
  # widget Turnstile (workers-lyn.tf) : la clé n'est pas dans git et suit le widget s'il est recréé.
  content = replace(join("\n", [
    file("${path.module}/workers/telepitpit/impots-tables.js"),
    file("${path.module}/workers/telepitpit/tarif-electricite.js"),
    file("${path.module}/workers/telepitpit/bienvenue-tables.js"),
    file("${path.module}/workers/telepitpit/celi-tables.js"),
    file("${path.module}/workers/telepitpit/garde-tables.js"),
    file("${path.module}/workers/telepitpit/tal-tables.js"),
    file("${path.module}/workers/telepitpit/rqap-tables.js"),
    file("${path.module}/workers/telepitpit/ae-tables.js"),
    file("${path.module}/workers/telepitpit/enfants-tables.js"),
    file("${path.module}/workers/telepitpit/maison-neuve-tables.js"),
    file("${path.module}/workers/telepitpit/vacances-tables.js"),
    file("${path.module}/workers/telepitpit/emprunt-tables.js"),
    file("${path.module}/workers/telepitpit/bail-tables.js"),
    file("${path.module}/workers/telepitpit/imc-calcul.js"),
    file("${path.module}/workers/telepitpit/calculs.js"),
    file("${path.module}/workers/telepitpit/favicon.js"),
    file("${path.module}/workers/telepitpit/index.js"),
    file("${path.module}/workers/telepitpit/pige.js"),
    file("${path.module}/workers/telepitpit/outils.js"),
    file("${path.module}/workers/telepitpit/lien-court.js"),
    file("${path.module}/workers/telepitpit/bob-suggestions.js"),
    file("${path.module}/workers/telepitpit/serveur.js"),
    file("${path.module}/workers/telepitpit/pages-lastmod.js"),
    file("${path.module}/workers/telepitpit/pages.js"),
    file("${path.module}/workers/telepitpit/mcp-outils.js"),
    file("${path.module}/workers/telepitpit/mcp.js"),
  ]), "A_REMPLACER_PAR_LA_CLE_DU_WIDGET", cloudflare_turnstile_widget.lien_court.sitekey)
  main_module = "index.js"

  # Liaisons. Débit du serveur MCP (tu.pitonnes.ca/mcp), par IP. Un upload de Worker REMPLACE tous
  # les bindings : chacun doit donc être déclaré ici. `period` n'accepte
  # que 10 ou 60 ; le compte est par emplacement Cloudflare, pas exact : un frein contre
  # l'abus, pas une comptabilité. namespace_id : unique au compte (bob-chat a 1101).
  # Les secrets posés à la main (voir plus haut) y survivent.
  keep_bindings = ["secret_text"]

  bindings = [
    {
      name = "TURNSTILE_SECRET"
      type = "secret_text"
      text = cloudflare_turnstile_widget.lien_court.secret
    },
    {
      # Messages à Bob (par IP, par emplacement Cloudflare : un frein, pas une comptabilité). Chacun
      # appelle le GPU de bob : 6 par minute suffisent à une vraie conversation. namespace_id unique
      # au compte (1101 bob-chat, 1102 MCP, 1103 lyn).
      name         = "SUGG_RL"
      type         = "ratelimit"
      namespace_id = "1104"
      simple = {
        limit  = 6
        period = 60
      }
    },
    {
      # Envois du résumé vers ntfy : deux par minute et par IP.
      name         = "SUGG_ENVOI_RL"
      type         = "ratelimit"
      namespace_id = "1105"
      simple = {
        limit  = 2
        period = 60
      }
    },
    {
      name         = "MCP_RL"
      type         = "ratelimit"
      namespace_id = "1102"
      simple = {
        limit  = 30
        period = 60
      }
    },
  ]

  compatibility_date = "2026-10-01"
}

# Le site vit à tu.pitonnes.ca. Les trois autres noms pointent sur le MÊME Worker, qui répond par une
# redirection (301 ; 308 pour /mcp : le POST garde sa méthode) : voir HOTE_PRINCIPAL dans index.js.
# telepitpit.com est gardé pour un futur projet : il ne fait plus que rediriger.
# Les zones sont créées à la main (Porkbun → Cloudflare) puis importées ; la zone pitonnes.ca doit être
# « active » (serveurs de noms changés chez Porkbun) avant l'apply, sinon les domaines personnalisés échouent.
locals {
  zone_telepitpit_com = "4b6b5a6af41240b851320e995065a299"
  zone_pitonnes_ca    = "c5ac968de0a9a6df8b8b9d6f751729e8"
  hotes_telepitpit = {
    "tu.pitonnes.ca"  = local.zone_pitonnes_ca
    "pitonnes.ca"     = local.zone_pitonnes_ca
    "www.pitonnes.ca" = local.zone_pitonnes_ca
    "telepitpit.com"  = local.zone_telepitpit_com
  }
}

resource "cloudflare_workers_custom_domain" "telepitpit" {
  for_each   = local.hotes_telepitpit
  account_id = var.account_id
  zone_id    = each.value
  hostname   = each.key
  service    = cloudflare_workers_script.telepitpit.script_name
}

# L'ancien domaine personnalisé (une seule ressource, sans for_each) devient la clé "telepitpit.com" :
# aucun changement chez Cloudflare.
moved {
  from = cloudflare_workers_custom_domain.telepitpit
  to   = cloudflare_workers_custom_domain.telepitpit["telepitpit.com"]
}
