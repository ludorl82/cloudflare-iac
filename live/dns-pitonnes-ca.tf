# pitonnes.ca — zone créée à la main dans Cloudflare (2026-11-12) puis IMPORTÉE ici, sans la recréer.
# Aucun enregistrement DNS à la main : tu.pitonnes.ca, pitonnes.ca et www.pitonnes.ca sont créés par les
# domaines personnalisés du Worker (workers-telepitpit.tf). Serveurs de noms (à mettre chez Porkbun) :
# adel.ns.cloudflare.com et matt.ns.cloudflare.com.
#
# Search Console (propriété de domaine, 2026-11-13) : preuve de propriété, TXT à l'apex.
# Posé ici et non par la validation automatique de Google, qui écrirait dans le DNS hors du code.

import {
  to = cloudflare_zone.pitonnes_ca
  id = "c5ac968de0a9a6df8b8b9d6f751729e8"
}

resource "cloudflare_zone" "pitonnes_ca" {
  account = { id = var.account_id }
  name    = "pitonnes.ca"
  type    = "full"
}

resource "cloudflare_dns_record" "pitonnes_ca_txt_google_site_verification" {
  content = "\"google-site-verification=o3tcBfb3PrOlJVc8XjbHdyImRqG6Uk1Ctq20bj-R1zk\""
  name    = "pitonnes.ca"
  proxied = false
  ttl     = 3600
  type    = "TXT"
  zone_id = cloudflare_zone.pitonnes_ca.id
}
