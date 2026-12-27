# cerveau.tptpt.net — the front door of Bob's brains: the local chat model on
# bob (/v1/chat/completions), the relief by LiteLLM
# (/engines/haiku-site/chat/completions) and bge-m3 (/v1/embeddings). Called
# ollama.tptpt.net until the Ollama behind it was long gone.
#
# Two layers. The whole host is on the human OTP policy, so every path not
# opened below is closed. Each machine path is one narrow application on a
# service-token policy (Access matches a path prefix: one broad app on /v1/
# would only look like it said what is open). The embeddings accept bob-chat's
# token only, the chat both Workers'. Creating a hostname before its gate
# leaves an unauthenticated model server on the internet: the DNS record and
# the tunnel rules depend_on these applications.

# Reusable, and tofu-managed rather than a hand-created UUID like the legacy
# twelve — v5 can create reusable policies, as ludo_otp_login_reusable proves.
# The token itself is NOT declared here: creating it in tofu would write its
# client_secret into terraform.tfstate in S3. It was minted out of band and is
# referenced by id, which is not a secret.
resource "cloudflare_zero_trust_access_policy" "cerveau_service_token" {
  account_id = var.account_id
  decision   = "non_identity"
  name       = "bob-chat service token (cerveau)"

  include = [
    {
      service_token = {
        token_id = "6725feac-75df-461a-b739-8946587b9edc"
      }
    },
  ]
}

# Le jeton du chat de suggestions de tu.pitonnes.ca (Worker telepitpit, secrets CF_ACCESS_CLIENT_ID /
# CF_ACCESS_CLIENT_SECRET posés à la main). Politique à part, attachée au chat (/v1/chat/completions) SEULEMENT : ce jeton
# n'ouvre pas /v1/embeddings. Créé hors tofu (son secret finirait dans l'état S3) ; seul l'id, qui n'est pas
# secret, est ici. Expire le 2027-11-13 : à renouveler avant.
resource "cloudflare_zero_trust_access_policy" "cerveau_service_token_tu_pitonnes" {
  account_id = var.account_id
  decision   = "non_identity"
  name       = "bob-chat service token (tu.pitonnes.ca, cerveau chat)"

  include = [
    {
      service_token = {
        token_id = "a592ae73-73d1-4669-88f7-978d4ba8d59f"
      }
    },
  ]
}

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
      id         = cloudflare_zero_trust_access_policy.cerveau_service_token.id
      precedence = 1
    },
    {
      id         = cloudflare_zero_trust_access_policy.cerveau_service_token_tu_pitonnes.id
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
      id         = cloudflare_zero_trust_access_policy.cerveau_service_token.id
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
      id         = cloudflare_zero_trust_access_policy.cerveau_service_token.id
      precedence = 1
    },
  ]
  # Service tokens carry no session; every request re-authenticates.
  session_duration = "0s"
  type             = "self_hosted"
}

# Renamed with the hostname; same objects, nothing destroyed.
moved {
  from = cloudflare_zero_trust_access_policy.ollama_service_token
  to   = cloudflare_zero_trust_access_policy.cerveau_service_token
}

moved {
  from = cloudflare_zero_trust_access_policy.ollama_service_token_tu_pitonnes
  to   = cloudflare_zero_trust_access_policy.cerveau_service_token_tu_pitonnes
}
