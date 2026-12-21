# Access applications (phase 2) — imported 2026-07-26. 11 self-hosted apps,
# all OTP-gated per the tptpt.net Access doctrine (audited hourly by the
# access-audit CronJob).
#
# LIMITATION, deliberate: policies are wired by ID + precedence only. All 12
# policies are legacy app-scoped objects, which provider v5 cannot import or
# manage (cloudflare_zero_trust_access_policy is reusable-policies-only —
# probe returned "invalid ID"). The RULES inside them (who may log in) remain
# dashboard-managed until the policies are recreated as reusable ones; do that
# migration deliberately, not as an import side effect.

resource "cloudflare_zero_trust_access_application" "unifi_network_application" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "unifi.tptpt.net"
    },
  ]
  domain                     = "unifi.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "UniFi Network Application"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "cc2264a2-f618-4c4d-a3de-63dad19d290c"
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

resource "cloudflare_zero_trust_access_application" "kuma_dashboard" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "kuma.tptpt.net"
    },
  ]
  domain                     = "kuma.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Kuma dashboard"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "05c7c87b-36d6-46c0-8191-d5506aebae9c"
      precedence = 1
    },
    {
      id         = "17ca97b5-1c4e-43d0-9f9a-ccba3470f5c9"
      precedence = 2
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

# Kuma push endpoint — the one machine-to-machine hole in the Access wall.
#
# The drift checks run on GitHub-hosted runners (2026-08-07) and report by
# pushing to Kuma. LAN callers reach kuma.tptpt.in over private DNS and never
# touch Cloudflare; a runner has no such path, and its source address can never
# be on an IP-list bypass. So this app is scoped to the /api/push PATH only and
# gated by a service token — the runner sends CF-Access-Client-Id/Secret.
#
# Path scoping is load-bearing: this app is more specific than "Kuma dashboard"
# (whole host, OTP) and therefore wins for /api/push, while the dashboard stays
# human-only. Widening this app's path would hand the dashboard to a token.
#
# Unlike the legacy app-scoped policies noted at the top of this file, the
# policy here IS a reusable one (f760a154…, decision non_identity, include =
# service token kuma-push-gha, expires 2034-12-31), created via the API because
# provider v5 cannot create app-scoped rules. It is referenced by ID like all
# the others.
resource "cloudflare_zero_trust_access_application" "kuma_push" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = false
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "kuma.tptpt.net/api/push"
    },
  ]
  domain                     = "kuma.tptpt.net/api/push"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Kuma push (service token)"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "f760a154-21d0-43cb-b4a8-602e4f50b82c"
      precedence = 1
    },
  ]
  session_duration = "0s" # service tokens carry no session; re-auth per request
  type             = "self_hosted"
}

# Skips the OTP screen for requests coming from the house, so staging is one
# click from any machine here (and from Claude-in-Chrome, which was the actual
# complaint). Everywhere else still meets the login.
#
# bypass = NO authentication for those addresses, which includes anyone on the
# house wifi. Staging is a copy of a public blog, so that is an accepted trade
# rather than an oversight — do not copy this policy onto an app that guards
# anything real.
#
# WHY LITERAL CIDRs AND NOT ip_list, learned the expensive way 2026-09-09:
# this first pointed at the account IP list "whitelist"
# (ea4e02223aa04935a7e7c14435a59d7b) that the WAF reads as $whitelist. It
# applied clean, sat at precedence 1, and matched NOTHING — Cloudflare reported
# the caller as exactly the address the list held and still served the login
# page. That list lives in the RULES namespace (/accounts/../rules/lists);
# Access documents only "IP ranges", i.e. literal CIDRs, and accepted the list
# id without ever resolving it. A silent no-op, so assume nothing here is
# working until a request has actually gone through unauthenticated.
#
# WHO OWNS include: tofu, for now. The plan was to hand it to
# wan-ip-sync.timer on worker2 (it already chases this address for the WAF
# list) behind `lifecycle { ignore_changes = [include] }`. Two things stopped
# that, both worth knowing before trying again:
#
#   1. The token the timer uses, "Cloudflare Kuma Access IP Sync", can list
#      Access policies but cannot read or write an individual one — the PUT
#      comes back 1010 auth.forbidden. It needs Access: Apps and Policies
#      (read + edit) before the script can own this field.
#   2. ignore_changes with a bad value already in state is a trap: the first
#      apply wrote the ip_list form into state, and ignore_changes then made
#      every later apply resend that same invalid include, which the API now
#      rejects outright ("invalid ip_list rule"). It turned a wrong value into
#      a stuck one and took CI red with it.
#
# So the literal addresses live here and an ISP renumber is a visible apply,
# caught by the drift check, rather than a silent lockout. Re-add
# ignore_changes only once the token can write and state holds a VALID value.
#
# Both families are listed on purpose: drop the v6 half and a browser that
# prefers IPv6 quietly gets the login screen back.
resource "cloudflare_zero_trust_access_policy" "home_ip_bypass" {
  account_id = "02d1d1c280f4596af643f9f9395588d0"
  decision   = "bypass"
  name       = "Home IP bypass (staging)"
  include = [
    {
      ip = {
        ip = var.home_ipv4
      }
    },
    {
      ip = {
        ip = var.home_ipv6_prefix
      }
    },
  ]
}

resource "cloudflare_zero_trust_access_application" "labodeludo_dev_staging" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "dev.labodeludo.dev"
    },
  ]
  domain                     = "dev.labodeludo.dev"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "labodeludo.dev staging"
  options_preflight_bypass   = false
  # Order is the whole mechanism: the bypass must be evaluated BEFORE the OTP
  # policy, or the login screen wins and nothing changes. The OTP policy keeps
  # its dashboard-managed rules — only its precedence moves.
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.home_ip_bypass.id
      precedence = 1
    },
    {
      id         = "1a7f3871-b197-4263-909c-5365d5975494"
      precedence = 2
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

# The "Traefik dashboard" app (traefik.tptpt.net) was removed 2026-08-06 along
# with aws's Docker Traefik — the dashboard it fronted no longer exists, and the
# in-cluster Traefik deliberately does not expose one.

resource "cloudflare_zero_trust_access_application" "grafana" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "grafana.tptpt.net"
    },
  ]
  domain                     = "grafana.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Grafana"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "84aa1be7-9151-46a6-8247-2ddec32f23ff"
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

resource "cloudflare_zero_trust_access_application" "cronicle" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "cronicle.tptpt.net"
    },
  ]
  domain                     = "cronicle.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Cronicle"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "80e69e67-a3b8-4af3-aa16-c44b7d7fbe51"
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

resource "cloudflare_zero_trust_access_application" "frigate_nvr" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "frigate.tptpt.net"
    },
  ]
  domain                     = "frigate.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Frigate NVR"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "75bcc088-b0f8-4c3e-a266-9cd37af1db85"
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

# Mots d'éveil (k3s-iac#213): the page where the household records wake-word
# voices. Same two Google accounts as Frigate, in its own inline policy.
# Created by hand 2026-11-04, imported here 2026-11-08.
resource "cloudflare_zero_trust_access_application" "mots_eveil" {
  account_id                = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible      = true
  auto_redirect_to_identity = false
  destinations = [
    {
      type = "public"
      uri  = "eveil.tptpt.net"
    },
  ]
  domain                     = "eveil.tptpt.net"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "Mots d'éveil"
  options_preflight_bypass   = false
  policies = [
    {
      id         = "262bdbc8-893f-4b20-b01d-e291e24fecd2"
      precedence = 1
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}

# netbox + netalertx Access apps destroyed 2026-07-27 — both services
# decommissioned (their app-scoped policies were deleted with the apps).

# The staging site's public mirror. Cloudflare Pages serves every project at
# <project>.pages.dev whether you want it or not, so labodeludo-dev.pages.dev
# is a second, ungated copy of everything behind dev.labodeludo.dev. Pages' own
# "enable access policy" toggle does NOT cover it — that one protects preview
# deployments only, which is documented and easy to misread. This app is what
# actually closes it.
#
# The deploy pins --branch=staging (the project's production branch) so preview
# deployments are never created at all; if that ever changes, previews land on
# their own <hash>.pages.dev URLs and this app will not cover those either.
#
# Note the policy: this is the account's FIRST reusable one. The twelve legacy
# app-scoped policies cannot be shared or managed by provider v5 (see the header
# of this file), so the existing "Ludo OTP login" could not be attached to a
# second app — hence a reusable twin with the same single include rule, wired to
# the same identity. Recreating the legacy twelve this way is the migration the
# header describes; this is not that migration, just the first object that had
# no other option.
resource "cloudflare_zero_trust_access_policy" "ludo_otp_login_reusable" {
  account_id = "02d1d1c280f4596af643f9f9395588d0"
  decision   = "allow"
  name       = "Ludo OTP login (reusable)"
  # Spelled out to match the application above. The API left this unset when the
  # policy was created, and the provider plans it as "24h" regardless — so the
  # first apply writes it either way. Declaring it makes that an intended value
  # rather than a default silently materializing into a live auth object.
  session_duration = "24h"
  include = [
    {
      email = {
        email = var.owner_email
      }
    },
  ]
}

resource "cloudflare_zero_trust_access_application" "labodeludo_dev_staging_pages" {
  account_id                 = "02d1d1c280f4596af643f9f9395588d0"
  app_launcher_visible       = false
  auto_redirect_to_identity  = false
  domain                     = "labodeludo-dev.pages.dev"
  enable_binding_cookie      = false
  http_only_cookie_attribute = true
  name                       = "labodeludo.dev staging (pages.dev)"
  options_preflight_bypass   = false
  # Same bypass as the custom domain above, for the same reason: leaving it off
  # here means the *.pages.dev twin still shows the login screen, and the two
  # names serve identical content — a barrier on one of them protects nothing
  # while being an inconsistency someone has to rediscover later.
  policies = [
    {
      id         = cloudflare_zero_trust_access_policy.home_ip_bypass.id
      precedence = 1
    },
    {
      id         = cloudflare_zero_trust_access_policy.ludo_otp_login_reusable.id
      precedence = 2
    },
  ]
  session_duration = "24h"
  type             = "self_hosted"
}
