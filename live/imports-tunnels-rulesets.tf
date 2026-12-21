# Phase 3: the two remotely-managed tunnels + their ingress configurations.
# Phase 4: the four custom (kind=zone) rulesets. Managed WAF rulesets are
# Cloudflare's own and are not imported.

import {
  to = cloudflare_zero_trust_tunnel_cloudflared.k3s
  id = "02d1d1c280f4596af643f9f9395588d0/adc38d86-5a43-4cfa-9f48-c88720be7f17"
}

import {
  to = cloudflare_zero_trust_tunnel_cloudflared_config.k3s
  id = "02d1d1c280f4596af643f9f9395588d0/adc38d86-5a43-4cfa-9f48-c88720be7f17"
}

import {
  to = cloudflare_ruleset.labodeludo_dev_firewall
  id = "zones/bff51f4e74df6808a078ddf16ecba971/074ffbc391e54aee99f1251743a7a96c"
}

import {
  to = cloudflare_ruleset.parola_ca_firewall
  id = "zones/92f3193bf43cee71eaf434816159f1d5/bae2bc165dcc47089873722ae84e82b8"
}

import {
  to = cloudflare_ruleset.parola_ca_ratelimit
  id = "zones/92f3193bf43cee71eaf434816159f1d5/a2b4ebff0ce94952bfeb654fd3210fbb"
}

import {
  to = cloudflare_ruleset.tptpt_net_firewall
  id = "zones/ac2b2755b8dafa75877f34dd6d678fbb/e9a9e6f597ec45f1a51c7d6ac0320759"
}
