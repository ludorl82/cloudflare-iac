# telepitpit.com DNS — imported from live 2026-07-26 (6 records).
# Drafted with -generate-config-out and cleaned (null attrs, default settings
# blocks and empty tags stripped); resource names carry the record-id prefix
# the import blocks reference.

resource "cloudflare_dns_record" "dns_aws_telepitpit_com_a_6244ff" {
  content = var.aws_node_ip
  name    = "dns.aws.telepitpit.com"
  proxied = false
  ttl     = 3600
  type    = "A"
  zone_id = "4b6b5a6af41240b851320e995065a299"
}

resource "cloudflare_dns_record" "aws_telepitpit_com_a_4bba40" {
  content = var.aws_node_ip
  name    = "aws.telepitpit.com"
  proxied = false
  ttl     = 3600
  type    = "A"
  zone_id = "4b6b5a6af41240b851320e995065a299"
}

resource "cloudflare_dns_record" "aws_telepitpit_com_aaaa_b62d11" {
  content = var.aws_node_ipv6
  name    = "aws.telepitpit.com"
  proxied = false
  ttl     = 3600
  type    = "AAAA"
  zone_id = "4b6b5a6af41240b851320e995065a299"
}

# Search Console (propriété de domaine, 2026-11-12) : preuve de propriété pour
# l'indexation Google. À l'apex ; aucun autre TXT n'existe à cet endroit.
resource "cloudflare_dns_record" "telepitpit_com_txt_google_site_verification" {
  content = "\"google-site-verification=LCf_GYzEzHCRGkNOyLGidknAe8xE2PLv21HvM3STMfA\""
  name    = "telepitpit.com"
  proxied = false
  ttl     = 3600
  type    = "TXT"
  zone_id = "4b6b5a6af41240b851320e995065a299"
}
