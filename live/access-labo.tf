# labo.tptpt.net — labo-mcp (k3s-iac/labo-mcp/), the PRIVATE MCP server that
# lets Claude read the lab's repos and add an idea to the backlog.
#
# Access cannot sit in front of the MCP endpoint itself: the Claude app wants
# OAuth 2.1 with dynamic client registration and PKCE, and fails against an
# Access login. So the server is its own OAuth authorization server, and
# Access is split the same way as cerveau.tptpt.net (access-cerveau.tf):
#
#   1. the whole host, on Ludo's OTP policy — every path not opened below is
#      closed, including /authorize, the one page a human sees. The server
#      verifies the JWT Access adds there (RS256, this app's AUD, issuer,
#      e-mail); the AUD goes into the labo-mcp Secret by hand after apply;
#   2. the four machine paths, on a bypass: /mcp (which demands the server's
#      own bearer token), /token, /register and /.well-known (the OAuth
#      metadata). Bypass, not a service token: the Claude app dials from
#      Anthropic's cloud and carries no Access credential.
#
# Bypass is the right word only because the server authenticates every one
# of these paths itself; do not reuse this policy for a path that does not.

resource "cloudflare_zero_trust_access_policy" "labo_mcp_oauth_bypass" {
  account_id = var.account_id
  decision   = "bypass"
  name       = "labo-mcp OAuth endpoints (server authenticates)"

  include = [
    {
      everyone = {}
    },
  ]
}

resource "cloudflare_zero_trust_access_application" "labo_host" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "labo.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "labo-mcp — everything but the OAuth paths"
  options_preflight_bypass   = false
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.ludo_otp_login_reusable.id
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

# One application, four path destinations: each is a prefix, and each names
# exactly one thing the server checks itself. "/authorize" is deliberately
# absent.
resource "cloudflare_zero_trust_access_application" "labo_oauth" {
  account_id                = var.account_id
  app_launcher_visible      = false
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "labo.tptpt.net/mcp"
    },
    {
      type = "public"
      uri  = "labo.tptpt.net/token"
    },
    {
      type = "public"
      uri  = "labo.tptpt.net/register"
    },
    {
      type = "public"
      uri  = "labo.tptpt.net/.well-known"
    },
  ]
  domain                     = "labo.tptpt.net/mcp"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "labo-mcp OAuth paths (bypass)"
  options_preflight_bypass   = false
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.labo_mcp_oauth_bypass.id
      precedence = 1
    },
  ]
  session_duration = "0s"
  type             = "self_hosted"
}

output "labo_access_aud" {
  description = "AUD tag of the labo.tptpt.net Access app, for the labo-mcp Secret (key aud)."
  value       = cloudflare_zero_trust_access_application.labo_host.aud
}
