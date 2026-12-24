# ollama.tptpt.net — the local fallback brain for labodeludo.dev's chat widget.
#
# The gate lands BEFORE the DNS record and tunnel ingress rule, deliberately and
# in a separate apply. Creating the hostname first would leave a window with an
# unauthenticated Ollama on the public internet, and Ollama's API is not
# read-only: it carries /api/pull, /api/create and /api/delete.
#
# Two applications, mirroring the kuma dashboard/push pair:
#
#   1. the whole host, on the human OTP policy — so every path that is not
#      explicitly opened below is closed;
#   2. /v1/chat/completions and /v1/embeddings only (Ollama's /api/chat and
#      /api/embed until 2026-12-10), on a service-token policy — the two
#      machine-to-machine holes, both used by the bob-chat Worker. The embeddings
#      was opened on 2026-09-11 for semantic search: the Worker embeds each
#      visitor question with bge-m3 so it can rank the corpus chunks the site
#      publishes. It is a second inference path, nothing more — it reads no
#      model and writes nothing.
#
# The ordering is what makes this safe, and it is the opposite of the obvious
# mistake: scoping ONLY the narrow path and leaving the host ungated would open
# the admin API to the world while looking locked down.

# Reusable, and tofu-managed rather than a hand-created UUID like the legacy
# twelve — v5 can create reusable policies, as ludo_otp_login_reusable proves.
# The token itself is NOT declared here: creating it in tofu would write its
# client_secret into terraform.tfstate in S3. It was minted out of band and is
# referenced by id, which is not a secret.
resource "cloudflare_zero_trust_access_policy" "ollama_service_token" {
  account_id = var.account_id
  decision   = "non_identity"
  name       = "bob-chat service token (ollama)"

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
resource "cloudflare_zero_trust_access_policy" "ollama_service_token_tu_pitonnes" {
  account_id = var.account_id
  decision   = "non_identity"
  name       = "bob-chat service token (tu.pitonnes.ca, ollama chat)"

  include = [
    {
      service_token = {
        token_id = "a592ae73-73d1-4669-88f7-978d4ba8d59f"
      }
    },
  ]
}

resource "cloudflare_zero_trust_access_application" "ollama_host" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "ollama.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Ollama (bob) — everything but the /v1 holes"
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

# The two machine-to-machine holes, on the OpenAI routes since 2026-12-10:
# bob runs llama-server (qwen4 at 256k, nixos-iac#393), which speaks only
# /v1. Same tokens, same split as the /api/chat and /api/embed pair they
# replaced (removed the same day): the chat accepts both Workers' tokens, the
# embeddings only bob-chat's. /v1/embeddings is routed to bge-m3 on vega by
# the tunnel (tunnels.tf). Two narrow apps rather than one on
# "ollama.tptpt.net/v1/": Access matches a path prefix, and two narrow apps
# say what is open where one broad one would only look like it did.
resource "cloudflare_zero_trust_access_application" "ollama_v1_chat" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "ollama.tptpt.net/v1/chat/completions"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Ollama chat /v1 (service token)"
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

# The chat's cloud relief (tunnels.tf): LiteLLM in the cluster, for bob-chat's
# token only. The tu.pitonnes.ca Worker has no use for it. The resource keeps
# the name it had for the local relief model, retired on 2026-12-23: renaming
# it would be a destroy.
resource "cloudflare_zero_trust_access_application" "ollama_relief_chat" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "ollama.tptpt.net/engines/haiku-site/chat/completions"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Chat relief by LiteLLM, haiku-site (service token)"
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

resource "cloudflare_zero_trust_access_application" "ollama_v1_embed" {
  account_id                 = var.account_id
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "ollama.tptpt.net/v1/embeddings"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Ollama embed /v1 (service token)"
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
