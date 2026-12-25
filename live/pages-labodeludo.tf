# labodeludo.dev production on Cloudflare Pages: the project, its domain, the R2
# bucket for the two files written at night, and the Worker that serves them.
#
# WHY. Production is an S3 website endpoint behind Cloudflare, and the root
# answers `cf-cache-status: DYNAMIC`: every visit goes all the way to S3, so
# any hiccup on that path shows live (2026-09-24, four minutes with no answer
# at all). Pages serves from Cloudflare's own network, with no origin apart.
# Staging has been on Pages since 2026-08-07 (project `labodeludo-dev`, made
# by hand, not in this repository).
#
# labodeludo.dev is served from here through cloudflare_pages_domain below and
# the apex CNAME in dns-labodeludo-dev.tf. The site's workflows still publish
# to S3 as well: to go back, point that CNAME at
# labodeludo.dev.s3-website.ca-central-1.amazonaws.com again.
#
# A second project rather than a second branch of `labodeludo-dev`: a custom
# domain only ever serves a project's production deployment, and that project's
# production branch is already staging's.

resource "cloudflare_pages_project" "labodeludo" {
  account_id        = var.account_id
  name              = "labodeludo"
  production_branch = "main"
}

# The apex CNAME depends on this one: a CNAME to pages.dev with no domain
# attached to the project answers 522.
resource "cloudflare_pages_domain" "labodeludo" {
  account_id   = var.account_id
  project_name = cloudflare_pages_project.labodeludo.name
  name         = "labodeludo.dev"
}

# The two files that are not in the site's repository: the bench's public
# results and the console snapshot, each written on its own schedule. See the
# header of workers/labodeludo-live/index.js.
resource "cloudflare_r2_bucket" "labodeludo_live" {
  account_id = var.account_id
  name       = "labodeludo-live"
  location   = "enam"
}

resource "cloudflare_workers_script" "labodeludo_live" {
  account_id  = var.account_id
  script_name = "labodeludo-live"

  content_file   = "${path.module}/workers/labodeludo-live/index.js"
  content_sha256 = filesha256("${path.module}/workers/labodeludo-live/index.js")
  main_module    = "index.js"

  compatibility_date = "2026-12-01"

  bindings = [
    {
      name        = "LIVE"
      type        = "r2_bucket"
      bucket_name = cloudflare_r2_bucket.labodeludo_live.name
    },
  ]
}

# The trailing * is for the query string. Cloudflare matches a route against
# the whole URL, so without it `resultats.json?v=123` skips the Worker and goes
# to the origin (seen 2026-12-16). The two writers read their file back with
# exactly that kind of address. The Worker itself only answers its exact
# paths; anything else the * lets in goes on to the origin. Routes sit in front
# of the origin whatever it is (S3 or Pages), which is how bob-chat already
# serves both sites.
#
# Safe before the writers move to R2: with no object in the bucket, the Worker
# hands the request to the origin untouched.
#
# Changing a `pattern` later is ForceNew, and the apply workflow's destroy
# gate will refuse it: a route change is a traffic change.
resource "cloudflare_workers_route" "labodeludo_live_banc" {
  zone_id = local.labodeludo_dev_zone_id
  pattern = "labodeludo.dev/banc/resultats.json*"
  script  = cloudflare_workers_script.labodeludo_live.script_name
}

# The speech bench's file (k3s-iac banc-modeles/veille_voix.py), 2026-12-25.
resource "cloudflare_workers_route" "labodeludo_live_banc_voix" {
  zone_id = local.labodeludo_dev_zone_id
  pattern = "labodeludo.dev/banc/voix.json*"
  script  = cloudflare_workers_script.labodeludo_live.script_name
}

resource "cloudflare_workers_route" "labodeludo_live_console" {
  zone_id = local.labodeludo_dev_zone_id
  pattern = "labodeludo.dev/console/instantane.json*"
  script  = cloudflare_workers_script.labodeludo_live.script_name
}
