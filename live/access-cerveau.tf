# cerveau.tptpt.net — the front door of Bob's brains: the local chat model on
# bob (/v1/chat/completions), the relief by LiteLLM
# (/engines/haiku-site/chat/completions) and bge-m3 (/v1/embeddings). It is the
# new name of ollama.tptpt.net, which no longer says what answers there; the
# old name keeps working until the Workers have moved (access-ollama.tf).
#
# Same split as the old name: the whole host on the human OTP policy, and one
# narrow application per machine path on the service tokens. The policies are
# the ones of access-ollama.tf: same tokens, nothing to mint or to set on the
# Workers.

resource "cloudflare_zero_trust_access_application" "cerveau_host" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "cerveau.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Cerveau de Bob — everything but the /v1 holes"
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

resource "cloudflare_zero_trust_access_application" "cerveau_v1_chat" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "cerveau.tptpt.net/v1/chat/completions"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Cerveau chat /v1 (service token)"
  options_preflight_bypass   = false
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.ollama_service_token.id
      precedence = 1
    },
    {
      id         = cloudflare_zero_trust_access_policy.ollama_service_token_tu_pitonnes.id
      precedence = 2
    },
  ]
  # Service tokens carry no session; every request re-authenticates.
  session_duration = "0s"
  type             = "self_hosted"
}

resource "cloudflare_zero_trust_access_application" "cerveau_relief_chat" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "cerveau.tptpt.net/engines/haiku-site/chat/completions"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Cerveau relief by LiteLLM, haiku-site (service token)"
  options_preflight_bypass   = false
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.ollama_service_token.id
      precedence = 1
    },
  ]
  # Service tokens carry no session; every request re-authenticates.
  session_duration = "0s"
  type             = "self_hosted"
}

resource "cloudflare_zero_trust_access_application" "cerveau_v1_embed" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "cerveau.tptpt.net/v1/embeddings"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Cerveau embed /v1 (service token)"
  options_preflight_bypass   = false
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.ollama_service_token.id
      precedence = 1
    },
  ]
  # Service tokens carry no session; every request re-authenticates.
  session_duration = "0s"
  type             = "self_hosted"
}
