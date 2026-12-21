# lyn — le raccourcisseur d'adresses public de Ludo : lyn.cx (les liens) et lyncx.com (renvoie au
# formulaire, un outil de tu.pitonnes.ca : /lien-court). Code et protections : workers/lyn/index.js.
#
# Les deux zones étaient déjà dans le compte (actives, sans aucun enregistrement) : les domaines
# personnalisés créent eux-mêmes l'enregistrement et le certificat de chaque nom.
#
# Secrets du Worker, posés À LA MAIN, jamais dans git ni dans l'état tofu : `keep_bindings` les
# préserve d'un apply à l'autre (un upload REMPLACE tout le reste des liaisons).
#   (TURNSTILE_SECRET n'est PAS à la main : il vient du widget ci-dessous, voir le commentaire du widget)
#   ADMIN_SECRET       au hasard (32 octets) : signe les adresses de désactivation, sale les compteurs
#   NTFY_URL           racine du serveur ntfy ; NTFY_TOKEN le jeton ; NTFY_TOPIC (défaut lyn-cx)
#   CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET   si ntfy est derrière Access
#   SAFE_BROWSING_KEY  facultatif : clé de l'API Google Safe Browsing
# Tant qu'ils manquent, le service refuse de créer ; les liens existants continuent de répondre.

locals {
  lyn_cx_zone_id    = "0c0666d2d95c156345b271d9b8a0b1bf"
  lyncx_com_zone_id = "d73dd1a8f58e17dbb2662ebe5c3d0bfa"
}

# Un enregistrement par lien : l:CODE = {u: destination, c: jour, r: signalements, x: désactivé},
# plus des compteurs expirants (rl:…, rp:…) sans IP en clair. Pas de TTL sur les liens.
resource "cloudflare_workers_kv_namespace" "lyn_liens" {
  account_id = var.account_id
  title      = "lyn-liens"
}

# Le test anti-robot du formulaire (tu.pitonnes.ca/lien-court). Le widget est créé ici ; sa clé de site
# (publique) est injectée dans la page par workers-telepitpit.tf et sa clé secrète est passée au Worker
# lyn comme secret_text (TURNSTILE_SECRET). Elle n'est ni dans git ni dans les journaux (`secret` et `text`
# sont sensibles : le plan écrit « sensitive value »). Elle est dans l'état tofu, comme tout attribut
# calculé d'une ressource : l'état est dans un seau S3 privé. `domains` : le formulaire vit sur
# tu.pitonnes.ca, pas sur lyn.cx.
resource "cloudflare_turnstile_widget" "lien_court" {
  account_id = var.account_id
  name       = "lien-court"
  domains    = ["tu.pitonnes.ca"]
  mode       = "managed"
}

resource "cloudflare_workers_script" "lyn" {
  account_id  = var.account_id
  script_name = "lyn"

  content_file   = "${path.module}/workers/lyn/index.js"
  content_sha256 = filesha256("${path.module}/workers/lyn/index.js")
  main_module    = "index.js"

  compatibility_date = "2026-10-01"

  keep_bindings = ["secret_text"]

  bindings = [
    {
      name = "TURNSTILE_SECRET"
      type = "secret_text"
      text = cloudflare_turnstile_widget.lien_court.secret
    },
    {
      name         = "LYN_LIENS"
      type         = "kv_namespace"
      namespace_id = cloudflare_workers_kv_namespace.lyn_liens.id
    },
    {
      # Rafale, par IP (création et signalement) ; le plafond quotidien est dans le KV.
      # `period` n'accepte que 10 ou 60. namespace_id unique au compte (1101 bob-chat, 1102 telepitpit).
      name         = "LYN_RL"
      type         = "ratelimit"
      namespace_id = "1103"
      simple = {
        limit  = 8
        period = 60
      }
    },
  ]
}

resource "cloudflare_workers_custom_domain" "lyn_cx" {
  account_id = var.account_id
  zone_id    = local.lyn_cx_zone_id
  hostname   = "lyn.cx"
  service    = cloudflare_workers_script.lyn.script_name
}

resource "cloudflare_workers_custom_domain" "lyncx_com" {
  account_id = var.account_id
  zone_id    = local.lyncx_com_zone_id
  hostname   = "lyncx.com"
  service    = cloudflare_workers_script.lyn.script_name
}

resource "cloudflare_workers_custom_domain" "lyncx_com_www" {
  account_id = var.account_id
  zone_id    = local.lyncx_com_zone_id
  hostname   = "www.lyncx.com"
  service    = cloudflare_workers_script.lyn.script_name
}
