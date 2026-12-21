# lbdl — the short links of labodeludo.dev on their own short domain, lbdl.dev.
#
# The Worker reads the list the site already publishes
# (labodeludo.dev/liens-courts.json) and answers each code with one 301; see
# the header of workers/lbdl/index.js. Nothing here changes when a code is
# added.
#
# lbdl.dev was bought at Porkbun (2026-10-26) and added to this account by
# hand, nameservers pointed here. The zone holds no record of its own: the
# custom domain below makes the Worker's DNS record and certificate, and owns
# them. The four records Cloudflare copied from Porkbun's parking page at
# onboarding (apex A x2, www and * CNAME to pixie.porkbun.com) were deleted by
# hand before the first apply: an existing apex record blocks a custom domain.

locals {
  lbdl_dev_zone_id = "7243e3188df4e73ebcf274dafbf02c26"
}

resource "cloudflare_workers_script" "lbdl" {
  account_id  = var.account_id
  script_name = "lbdl"

  content_file   = "${path.module}/workers/lbdl/index.js"
  content_sha256 = filesha256("${path.module}/workers/lbdl/index.js")
  main_module    = "index.js"

  compatibility_date = "2026-10-01"
}

# A custom domain rather than a route: the apex has no origin to override, and
# this way Cloudflare keeps the DNS record and the certificate in step with the
# Worker instead of a hand-made AAAA 100:: record.
resource "cloudflare_workers_custom_domain" "lbdl" {
  account_id = var.account_id
  zone_id    = local.lbdl_dev_zone_id
  hostname   = "lbdl.dev"
  service    = cloudflare_workers_script.lbdl.script_name
}
