# Import ids are zone_id/record_id; record ids only exist via the API
# (scripts/gen-dns-imports.sh regenerates this shape).

import {
  to = cloudflare_dns_record.aws_a
  id = "ac2b2755b8dafa75877f34dd6d678fbb/042c821cc477d582bf3aad8ea2799be4"
}

import {
  to = cloudflare_dns_record.aws_aaaa
  id = "ac2b2755b8dafa75877f34dd6d678fbb/acc2a32b2205e66d764ec4820c91d304"
}

import {
  to = cloudflare_dns_record.tunnel["cronicle"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/0ae351314d46543b6cde14a9fefc1955"
}

import {
  to = cloudflare_dns_record.tunnel["eveil"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/f38156b99ef066eacd73bf40300804ca"
}

import {
  to = cloudflare_dns_record.tunnel["frigate"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/f2641a8aad64d6b3db9fcf8a7a6c60e0"
}

import {
  to = cloudflare_dns_record.tunnel["grafana"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/315bacb420be5c3d97ab0df15e4b8d35"
}

import {
  to = cloudflare_dns_record.tunnel["kuma"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/2a1a82df678188455a0fa27a1d4783d6"
}

import {
  to = cloudflare_dns_record.tunnel["ntfy"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/3b70a2a55b98d509e4f10303a79cfa2e"
}

import {
  to = cloudflare_dns_record.tunnel["plex"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/82ee57568f27e675f1d6864628513aa4"
}

import {
  to = cloudflare_dns_record.tunnel["unifi"]
  id = "ac2b2755b8dafa75877f34dd6d678fbb/a94fcf06932c64381b2841c6a496d12d"
}

