# parola.ca DNS — imported from live 2026-07-26 (14 records).
# Drafted with -generate-config-out and cleaned (null attrs, default settings
# blocks and empty tags stripped); resource names carry the record-id prefix
# the import blocks reference.

resource "cloudflare_dns_record" "parola_ca_txt_597032" {
  content = "\"v=spf1 include:spf.forwardemail.net -all\""
  name    = "parola.ca"
  proxied = false
  ttl     = 1
  type    = "TXT"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "kp_parola_ca_cname_a03fbc" {
  comment = "KeePass WebDAV via Cloudflare Tunnel"
  content = "adc38d86-5a43-4cfa-9f48-c88720be7f17.cfargotunnel.com"
  name    = "kp.parola.ca"
  proxied = true
  ttl     = 1
  type    = "CNAME"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "parola_ca_mx_bea27d" {
  content  = "mx1.forwardemail.net"
  name     = "parola.ca"
  priority = 10
  proxied  = false
  ttl      = 1
  type     = "MX"
  zone_id  = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "autoconfig_parola_ca_cname_5a108a" {
  content = "autoconfig.forwardemail.net"
  name    = "autoconfig.parola.ca"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "_dmarc_parola_ca_txt_09e145" {
  content = "\"v=DMARC1; p=reject; pct=100; rua=mailto:${var.dmarc_report_email};\""
  name    = "_dmarc.parola.ca"
  proxied = false
  ttl     = 1
  type    = "TXT"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "fe_bounces_parola_ca_cname_319c86" {
  content = "forwardemail.net"
  name    = "fe-bounces.parola.ca"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "automatron_local_parola_ca_a_2f0a21" {
  content = "172.16.10.34"
  name    = "automatron-local.parola.ca"
  proxied = false
  ttl     = 1
  type    = "A"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "parola_ca_mx_54875f" {
  content  = "mx2.forwardemail.net"
  name     = "parola.ca"
  priority = 10
  proxied  = false
  ttl      = 1
  type     = "MX"
  zone_id  = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "parola_ca_txt_97e2b2" {
  content = "\"forward-email-site-verification=OVAFIg3gMz\""
  name    = "parola.ca"
  proxied = false
  ttl     = 1
  type    = "TXT"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "automatron_parola_ca_cname_c1e295" {
  content = "adc38d86-5a43-4cfa-9f48-c88720be7f17.cfargotunnel.com"
  name    = "automatron.parola.ca"
  proxied = true
  ttl     = 1
  type    = "CNAME"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "autodiscover_parola_ca_cname_eb0a0f" {
  content = "autodiscover.forwardemail.net"
  name    = "autodiscover.parola.ca"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

resource "cloudflare_dns_record" "fe_df20a909ef__domainkey_parola_ca_txt_0f1046" {
  content = "\"v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDId2MwqpqlbIhNU76trGwN0DBXiIGnqE+n9T26pYZeUX1oXkWe/GPftk85IY9yJt/Fpe5SnSU0XCM1qN/7WKOSSdkGAhyCzC215INQ5/n+/AIxTX+88ey6kqUcXh6NtOLawki/R1qQD5xENIrutYtZ+AIN+Pnqc5prnsFRuO9XzwIDAQAB;\""
  name    = "fe-df20a909ef._domainkey.parola.ca"
  proxied = false
  ttl     = 1
  type    = "TXT"
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

