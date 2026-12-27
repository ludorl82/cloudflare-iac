# tptpt.net DNS — the public zone (see dns-domain-split: tptpt.in is private,
# pfSense-only). Imported 2026-07-26 from live; 14 records.
#
# Every web service is a proxied CNAME into the "k3s" Cloudflare Tunnel
# (adc38d86, in-cluster cloudflared). Adding a service = one entry in
# local.tunnel_hosts. The second tunnel this file used to choose between was
# deleted 2026-08-06 — see tunnels.tf.

locals {
  tptpt_net_zone_id = "ac2b2755b8dafa75877f34dd6d678fbb"

  tunnel_k3s = "adc38d86-5a43-4cfa-9f48-c88720be7f17.cfargotunnel.com"

  # Hostnames that stay out of this repository (var.private_tunnel_hosts) are
  # merged in below; they ride the same tunnel.
  tunnel_hosts = merge({
    articles  = local.tunnel_k3s
    cerveau   = local.tunnel_k3s
    cronicle  = local.tunnel_k3s
    eveil     = local.tunnel_k3s
    frigate   = local.tunnel_k3s
    grafana   = local.tunnel_k3s
    hockey    = local.tunnel_k3s
    kuma      = local.tunnel_k3s
    labo      = local.tunnel_k3s
    meteo     = local.tunnel_k3s
    ntfy      = local.tunnel_k3s
    ollama    = local.tunnel_k3s
    plex      = local.tunnel_k3s
    transport = local.tunnel_k3s
    unifi     = local.tunnel_k3s
  }, { for h in var.private_tunnel_hosts : h => local.tunnel_k3s })
}

resource "cloudflare_dns_record" "tunnel" {
  for_each = local.tunnel_hosts

  zone_id = local.tptpt_net_zone_id
  name    = "${each.key}.tptpt.net"
  type    = "CNAME"
  content = each.value
  proxied = true
  ttl     = 1

  # The gates of cerveau.tptpt.net exist before the name does: one apply creates
  # both, and nothing else would order them.
  depends_on = [
    cloudflare_zero_trust_access_application.cerveau_host,
    cloudflare_zero_trust_access_application.cerveau_v1_chat,
    cloudflare_zero_trust_access_application.cerveau_relief_chat,
    cloudflare_zero_trust_access_application.cerveau_v1_embed,
    cloudflare_ruleset.tptpt_net_firewall,
  ]
}

# The bare aws node, unproxied — WireGuard endpoint and direct SSH; hex-of-
# last-octet IPv6 (::7 for .7). This IP is aws_eip.aws_node in aws-iac.
resource "cloudflare_dns_record" "aws_a" {
  zone_id = local.tptpt_net_zone_id
  name    = "aws.tptpt.net"
  type    = "A"
  content = var.aws_node_ip
  proxied = false
  ttl     = 3600
}

resource "cloudflare_dns_record" "aws_aaaa" {
  zone_id = local.tptpt_net_zone_id
  name    = "aws.tptpt.net"
  type    = "AAAA"
  content = var.aws_node_ipv6
  proxied = false
  ttl     = 3600
}

