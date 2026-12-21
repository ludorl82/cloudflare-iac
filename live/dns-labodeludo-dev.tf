# labodeludo.dev DNS — imported from live 2026-07-26 (6 records).
# Drafted with -generate-config-out and cleaned (null attrs, default settings
# blocks and empty tags stripped); resource names carry the record-id prefix
# the import blocks reference.

resource "cloudflare_dns_record" "labodeludo_dev_txt_03d5f1" {
  content = "\"google-site-verification=9vocGNgxlWnpZHIzkvziYNxyYWLdQQ4QWj2aIYk2XVw\""
  name    = "labodeludo.dev"
  proxied = false
  ttl     = 3600
  type    = "TXT"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

# Staging. Pointed at the `k3s` tunnel until 2026-08-07, when the site moved
# from an nginx pod to Cloudflare Pages — same hostname, same Access app, no
# origin. Must stay proxied: an unproxied CNAME to pages.dev would bypass
# Access entirely.
resource "cloudflare_dns_record" "dev_labodeludo_dev_cname_4e896a" {
  content = "labodeludo-dev.pages.dev"
  name    = "dev.labodeludo.dev"
  proxied = true
  ttl     = 1
  type    = "CNAME"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

# Production, on Cloudflare Pages (pages-labodeludo.tf). Was the S3 website
# endpoint labodeludo.dev.s3-website.ca-central-1.amazonaws.com; putting that
# value back is the way back, as long as the site still publishes to S3.
resource "cloudflare_dns_record" "labodeludo_dev_cname_f1c126" {
  content = "labodeludo.pages.dev"
  name    = "labodeludo.dev"
  proxied = true
  ttl     = 1
  type    = "CNAME"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"

  depends_on = [cloudflare_pages_domain.labodeludo]
}

resource "cloudflare_dns_record" "_d138036e50bc4aad1ec635c6ddb9905c_www_labodeludo_dev_cname_b59ee5" {
  content = "_a5382cf3ec5414a4124a8e003477efe2.duyqrilejt.acm-validations.aws"
  name    = "_d138036e50bc4aad1ec635c6ddb9905c.www.labodeludo.dev"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

resource "cloudflare_dns_record" "_df3cbfc03d5e972b9c2f3fd2af48c0d0_labodeludo_dev_cname_4ec531" {
  content = "e39ca2b10fd969221a6095c3ae2fd5c0.f9bc2d2cfd1a5ca1ea5a75243bfc210b.5d5b24499617d.comodoca.com"
  name    = "_df3cbfc03d5e972b9c2f3fd2af48c0d0.labodeludo.dev"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

resource "cloudflare_dns_record" "_f6071f623efff973a4739aca1bb3019d_labodeludo_dev_cname_b231f1" {
  content = "_8342110d94712929b7285ae21eeaf0b3.duyqrilejt.acm-validations.aws"
  name    = "_f6071f623efff973a4739aca1bb3019d.labodeludo.dev"
  proxied = false
  ttl     = 1
  type    = "CNAME"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

# articles-mcp's public address (see tunnels.tf for why it lives here and
# not under tptpt.net). Proxied into the k3s tunnel like every tptpt.net
# service; local.tunnel_k3s is defined in dns-tptpt-net.tf.
resource "cloudflare_dns_record" "articles_labodeludo_dev" {
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
  name    = "articles.labodeludo.dev"
  type    = "CNAME"
  content = local.tunnel_k3s
  proxied = true
  ttl     = 1
}
