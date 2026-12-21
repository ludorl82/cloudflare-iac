# Access applications import as accounts/<account_id>/<app_id>.
# App-scoped policies come along inside the application resource (v5).

import {
  to = cloudflare_zero_trust_access_application.cronicle
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/cfd461f5-6dac-4a51-8c6f-08d1c1407c0c"
}

import {
  to = cloudflare_zero_trust_access_application.unifi_network_application
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/18f4496a-29b7-4e1f-aeeb-bcfcb7fc50dc"
}

import {
  to = cloudflare_zero_trust_access_application.kuma_dashboard
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/209d25cf-7d18-42d3-be5f-4b30ea0af7f5"
}

import {
  to = cloudflare_zero_trust_access_application.mots_eveil
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/b8d2ca18-a5a6-449a-b3ce-857d8a26844f"
}

import {
  to = cloudflare_zero_trust_access_application.frigate_nvr
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/0b563acc-b3b5-4794-8dc6-6cc89c9bb20a"
}

import {
  to = cloudflare_zero_trust_access_application.grafana
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/3e016df7-dcbc-48df-809c-3c561d2034e8"
}

import {
  to = cloudflare_zero_trust_access_application.labodeludo_dev_staging
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/7277f2e8-5e51-499f-9e30-bc165e84a1e8"
}


# Created by API 2026-08-07 during the staging-to-Pages move, then imported —
# the pages.dev mirror was live and ungated, so it was closed first and
# declared second.
#
# Mind the two ID formats: applications take `accounts/<account_id>/<app_id>`,
# reusable policies take a bare `<account_id>/<policy_id>` with no `accounts/`
# prefix. Using the application form for the policy fails the plan with a bare
# `Error: invalid ID` that names neither the resource nor the expected shape —
# the same unhelpful message the file header records from probing the legacy
# app-scoped policies, which is a misleading coincidence: there it meant "not
# importable at all", here it only meant "wrong format".
import {
  to = cloudflare_zero_trust_access_application.labodeludo_dev_staging_pages
  id = "accounts/02d1d1c280f4596af643f9f9395588d0/3f846cd4-b2b4-439a-9801-fe2e3c7bbe28"
}

import {
  to = cloudflare_zero_trust_access_policy.ludo_otp_login_reusable
  id = "02d1d1c280f4596af643f9f9395588d0/69fa3e1a-1bbc-461c-9a4d-8105d86bd817"
}
