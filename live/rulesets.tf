# Phase 4: the four custom (kind=zone) rulesets, adopted as-is — including
# the parola.ca WebDAV protections built after the 2026-07-09 lockout
# incident (rate limit + geo restriction + the kill-switch rule, preserved in
# whatever enabled/disabled state it was imported in). Cloudflare-managed WAF
# rulesets are not imported. Historically these were edited via dashboard
# because API edits were painful; now that the exact live rules are code,
# prefer editing here — the 0-change import proves the representation is
# faithful.

resource "cloudflare_ruleset" "parola_ca_ratelimit" {
  description = ""
  kind        = "zone"
  name        = "default"
  phase       = "http_ratelimit"
  rules = [
    {
      action = "block"
      action_parameters = {
      }
      description = "kp-webdav-ratelimit"
      enabled     = true
      expression  = "(http.host eq \"kp.parola.ca\")"
      ratelimit = {
        characteristics     = ["ip.src", "cf.colo.id"]
        mitigation_timeout  = 10
        period              = 10
        requests_per_period = 20
        requests_to_origin  = false
      }
      ref = "3e1a462f2b9f49dcadf02c8518eeafe9"
    },
  ]
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}

# articles.labodeludo.dev is open to anyone, and each search embeds the
# question on bob's GPU. A Claude connector is dialled from Anthropic's cloud,
# so every public user of it shares a few source IPs: this caps the GPU work
# they cause together, not one person. A search is one or two requests;
# 30 per 10 s still leaves room for several at once. The lab's own
# connectors use articles.tptpt.net, which this rule does not touch.
resource "cloudflare_ruleset" "labodeludo_dev_ratelimit" {
  kind    = "zone"
  name    = "default"
  phase   = "http_ratelimit"
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
  rules = [
    {
      action      = "block"
      description = "articles-mcp public address"
      enabled     = true
      expression  = "(http.host eq \"articles.labodeludo.dev\")"
      ratelimit = {
        characteristics     = ["ip.src", "cf.colo.id"]
        mitigation_timeout  = 10
        period              = 10
        requests_per_period = 30
        requests_to_origin  = false
      }
    },
  ]
}

resource "cloudflare_ruleset" "labodeludo_dev_firewall" {
  description = ""
  kind        = "zone"
  name        = "default"
  phase       = "http_request_firewall_custom"
  rules = [
    {
      action = "block"
      action_parameters = {
      }
      description = "block spammers and threats"
      enabled     = true
      expression  = "(cf.threat_score ge 10)"
      ref         = "6ecf0771fa944521a3672031596b3135"
    },
    {
      action = "managed_challenge"
      action_parameters = {
      }
      description = "Auto challenge whitelist ips"
      enabled     = true
      expression  = "(ip.src in $whitelist and http.request.uri.path in {\"/wp-admin\" \"/wp-login.php\" \"/api\"})"
      ref         = "91e3f14d2ec64a5797c55be586244cf8"
    },
    {
      action = "js_challenge"
      action_parameters = {
      }
      description = "Interactive challenge otherwise"
      enabled     = true
      expression  = "(http.request.uri.path in {\"/wp-admin\" \"/api\" \"/wp-login.php\"})"
      ref         = "bf802564af904ddfaf32a2031d57857e"
    },
  ]
  zone_id = "bff51f4e74df6808a078ddf16ecba971"
}

resource "cloudflare_ruleset" "tptpt_net_firewall" {
  description = ""
  kind        = "zone"
  name        = "default"
  phase       = "http_request_firewall_custom"
  rules = [
    {
      action = "block"
      action_parameters = {
      }
      description = "Geo-restrict plex.tptpt.net and ntfy.tptpt.net to Canada only"
      enabled     = true
      # Exception: Forward Email (outside Canada) POSTs webhooks to ntfy topics
      # named bga-<random>. The prefix is public, the random suffix is the secret
      # (kept in KeePass, never here). POST only: reading a topic stays CA-only.
      # Second exception: the lyn Worker (lyn.cx) publishes its abuse alerts with a
      # JSON POST to the server root "/". Its requests leave from whichever Cloudflare
      # colo served the visitor, so they are not reliably "CA". Auth (deny-all + a
      # write-only token on lyn-cx) still applies; only the country check is skipped.
      expression = "(http.host eq \"plex.tptpt.net\" or http.host eq \"ntfy.tptpt.net\") and ip.src.country ne \"CA\" and not (http.host eq \"ntfy.tptpt.net\" and http.request.method eq \"POST\" and starts_with(http.request.uri.path, \"/bga-\")) and not (http.host eq \"ntfy.tptpt.net\" and http.request.method eq \"POST\" and http.request.uri.path eq \"/\")"
      ref        = "fac2b5ce009b485da1efcf0733352b85"
    },
    # The same rule covers both names of Bob's brains while ollama.tptpt.net is
    # replaced by cerveau.tptpt.net (access-cerveau.tf).
    #
    # ollama.tptpt.net fronts a raw Ollama server on bob, and that API is not
    # read-only — /api/pull, /api/create and /api/delete all live there. Access
    # gates the host, but this blocks everything except the method+paths the
    # Workers use, so a leaked service token buys an attacker inference and
    # nothing else. Two independent gates on purpose: Access is the
    # authentication, this is the authorization.
    #
    # The OpenAI routes /v1/chat/completions and /v1/embeddings ONLY since
    # 2026-12-10: bob runs llama-server now (nixos-iac#393), which speaks only
    # /v1, and the embeddings go to bge-m3 on vega. Ollama's /api/chat and
    # /api/embed, kept open for the transition, are closed again (nothing
    # behind this name answers them any more). /engines/haiku-site/chat/completions
    # since 2026-12-23: the chat's cloud relief, by LiteLLM (tunnels.tf).
    {
      action = "block"
      action_parameters = {
      }
      description = "cerveau.tptpt.net and ollama.tptpt.net: allow only POST /v1/chat/completions, /v1/embeddings, /engines/haiku-site/chat/completions"
      enabled     = true
      expression  = "http.host in {\"cerveau.tptpt.net\" \"ollama.tptpt.net\"} and not (http.request.method eq \"POST\" and (http.request.uri.path eq \"/v1/chat/completions\" or http.request.uri.path eq \"/v1/embeddings\" or http.request.uri.path eq \"/engines/haiku-site/chat/completions\"))"
    },
  ]
  zone_id = "ac2b2755b8dafa75877f34dd6d678fbb"
}

resource "cloudflare_ruleset" "parola_ca_firewall" {
  description = ""
  kind        = "zone"
  name        = "default"
  phase       = "http_request_firewall_custom"
  rules = [
    {
      action = "block"
      action_parameters = {
      }
      description = "block spammers and threats"
      enabled     = true
      expression  = "(cf.threat_score ge 10)"
      ref         = "8d9f76f866024633847b7b6618f79684"
    },
    {
      action = "block"
      action_parameters = {
      }
      description = "Zone lockdown [Template]"
      enabled     = true
      expression  = "(not ip.src in $whitelist and http.request.uri.path in {\"/api\" \"/auth\"})"
      ref         = "9c00674d9afe459e9ff2c243567148a9"
    },
    {
      action = "block"
      action_parameters = {
      }
      description = "geo-block kp.parola.ca to Canada only"
      enabled     = true
      expression  = "(http.host eq \"kp.parola.ca\" and ip.src.country ne \"CA\")"
      ref         = "60d914ebf95a40c78523d6e8cfcd6cd9"
    },
  ]
  zone_id = "92f3193bf43cee71eaf434816159f1d5"
}
