# One tunnel: `k3s`, in-cluster connectors, every public hostname in the lab.
#
# It is REMOTELY managed (remote_config=true) — ingress rules live in
# Cloudflare, not in any connector-side config file — so this file is the
# source of truth for hostname -> origin routing. The tunnel secret is not
# managed (write-only attribute, never read back).
#
# The second tunnel, `keepass-webdav` (2fef02a3), was deleted 2026-08-06. It
# was the legacy aws-docker connector: the one piece of the edge path that
# lived outside the cluster, on a host that is itself a k3s node. Its last
# five hostnames are all above except traefik.tptpt.net, which was retired
# outright along with the Docker Traefik dashboard it fronted.
#
# dev.labodeludo.dev was removed 2026-08-07: the staging site moved to
# Cloudflare Pages, so it is served at the edge and no longer reaches an origin
# through this tunnel at all. It was the only rule pointing at Traefik's plain
# HTTP entrypoint.
#
# Ordering note: this is a single array and Cloudflare evaluates it in order,
# with the http_status:404 catch-all last. Appending is safe; inserting ahead
# of a more specific rule is not.

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "k3s" {
  account_id = "02d1d1c280f4596af643f9f9395588d0"
  config = {
    ingress = concat([
      {
        hostname = "cronicle.tptpt.net"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "cronicle.tptpt.net"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      {
        hostname = "frigate.tptpt.net"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "frigate.tptpt.net"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      {
        hostname = "grafana.tptpt.net"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "grafana.tptpt.net"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      {
        hostname = "unifi.tptpt.net"
        origin_request = {
          no_tls_verify = true
        }
        service = "https://unifi.unifi.svc.cluster.local:8443"
      },
      {
        hostname = "plex.tptpt.net"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "plex.tptpt.net"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      # Basic auth is applied by the in-cluster Traefik Middleware, so this must
      # route through Traefik and not straight at the WebDAV Service — a direct
      # dial would expose the .kdbx files unauthenticated.
      {
        hostname = "kp.parola.ca"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "kp.parola.ca"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      # The router (pfSense) and automatron (Home Assistant) are not cluster
      # workloads and have no in-cluster IngressRoute, so the connector dials
      # their LAN addresses directly rather than hopping through Traefik. The
      # aws-resident connector reaches both over the WireGuard tunnel. The
      # router's rule comes from var.private_tunnel_ingress, spliced in at
      # this very place: the order of the rules is part of the configuration.
      ], var.private_tunnel_ingress, [
      {
        hostname = "automatron.parola.ca"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "automatron.parola.ca"
        }
        service = "https://172.16.10.34:443"
      },
      {
        hostname = "ntfy.tptpt.net"
        service  = "http://ntfy.ntfy.svc.cluster.local:80"
      },
      {
        hostname = "kuma.tptpt.net"
        service  = "http://uptime-kuma.kuma.svc.cluster.local:80"
      },
      # The Access apps and the WAF rule that gate this hostname were applied
      # FIRST, in a separate change: creating the name before the gate would
      # have put an unauthenticated Ollama on the internet, and that API carries
      # /api/pull, /api/create and /api/delete.
      # The embeddings go to bge-m3 on vega's RTX 3050 (k3s-iac bge-m3/,
      # llama-server) since 2026-12-10: qwen4 at 256k takes all three of bob's
      # 3060s and bge-m3 no longer fits beside it. Same GGUF as Ollama's, so the
      # site's index stays valid. (An earlier /api/embed path rule, to a pod on
      # bob's third card, was removed 2026-09-15.)
      #
      # The path rule sits BEFORE the catch-all: the tunnel takes the first
      # matching rule, so a path rule placed after it is never reached. And it
      # routes by PATH rather than by a new hostname — same name means the same
      # Access applications and the same WAF rule, while a second hostname is a
      # second public surface to gate, and gating is the part that gets
      # forgotten.
      {
        hostname = "ollama.tptpt.net"
        path     = "^/v1/embeddings$"
        service  = "http://bge-m3.bge-m3.svc.cluster.local:80"
      },
      # The chat's cloud relief: LiteLLM (k3s-iac litellm/), one model only, the
      # one in the path. Its own key is asked on top of Access. By PATH on the
      # same name, for the reason given above.
      {
        hostname = "ollama.tptpt.net"
        path     = "^/engines/haiku-site/chat/completions$"
        service  = "http://litellm.litellm.svc.cluster.local:4000"
      },
      #
      # Everything on this hostname is the host's Ollama, dialled straight
      # at its LAN address like the router and automatron — it is not a cluster
      # workload and has no IngressRoute. Plain HTTP, so no origin_request
      # block. Serves the chat model for labodeludo.dev's widget.
      {
        hostname = "ollama.tptpt.net"
        service  = "http://172.16.10.129:11434"
      },
      # cerveau.tptpt.net: the same three rules under the name that replaces
      # ollama.tptpt.net. Both answer until the old one is removed.
      {
        hostname = "cerveau.tptpt.net"
        path     = "^/v1/embeddings$"
        service  = "http://bge-m3.bge-m3.svc.cluster.local:80"
      },
      {
        hostname = "cerveau.tptpt.net"
        path     = "^/engines/haiku-site/chat/completions$"
        service  = "http://litellm.litellm.svc.cluster.local:4000"
      },
      {
        hostname = "cerveau.tptpt.net"
        service  = "http://172.16.10.129:11434"
      },
      # hockey-mcp (k3s-iac/hockey-mcp/): the lab's first MCP server, the
      # Canadiens' schedule and live score. Deliberately WITHOUT Access — the
      # data is the NHL's public API, the server is read-only and holds no
      # secret, and a remote MCP connector is dialled from Anthropic's cloud,
      # where an Access login page would stop it. access-audit lists it as
      # its third exception.
      {
        hostname = "hockey.tptpt.net"
        service  = "http://hockey-mcp.hockey-mcp.svc.cluster.local:80"
      },
      # meteo-mcp (k3s-iac/meteo-mcp/): weather from Open-Meteo, for Bob, the
      # office observer and the Claude app. Without Access for the same
      # reasons as hockey; access-audit's fourth exception.
      {
        hostname = "meteo.tptpt.net"
        service  = "http://meteo-mcp.meteo-mcp.svc.cluster.local:80"
      },
      # transport-mcp (k3s-iac/transport-mcp/): exo buses and trains and the
      # REM, open data only. Without Access for the same reasons as hockey and
      # meteo; access-audit's fifth exception. Replaced quebec-mcp.
      {
        hostname = "transport.tptpt.net"
        service  = "http://transport-mcp.transport-mcp.svc.cluster.local:80"
      },
      # articles-mcp (k3s-iac/articles-mcp/): searches the labodeludo.dev
      # articles, Bob's and Ludo's. The blog is public, so without Access like
      # the others; access-audit's sixth exception.
      {
        hostname = "articles.tptpt.net"
        service  = "http://articles-mcp.articles-mcp.svc.cluster.local:80"
      },
      # labo-mcp (k3s-iac/labo-mcp/): the PRIVATE MCP server over the lab's
      # repos. Unlike the five above it is Access-gated (access-labo.tf):
      # the host on OTP, the OAuth paths bypassed because the server
      # authenticates them itself.
      {
        hostname = "labo.tptpt.net"
        service  = "http://labo-mcp.labo-mcp.svc.cluster.local:80"
      },
      # The same articles-mcp, under the blog's own domain: the ONE MCP
      # address shared publicly (the mcp-servers README, the articles), so
      # readers can try it without installing anything. articles.tptpt.net
      # stays for the lab's own connectors and is never advertised. Every
      # question is embedded by bob's GPU, so this host is rate-limited
      # (rulesets.tf, labodeludo_dev_ratelimit); tptpt.net is not.
      {
        hostname = "articles.labodeludo.dev"
        service  = "http://articles-mcp.articles-mcp.svc.cluster.local:80"
      },
      # Mots d'éveil (k3s-iac#213): the recording page for wake-word voices,
      # behind Access (access-apps.tf, mots_eveil). It was first added by hand
      # on 2026-11-04 and the 2026-11-07 apply of #57 erased it — declared
      # here so the next apply keeps it.
      {
        hostname = "eveil.tptpt.net"
        origin_request = {
          no_tls_verify      = true
          origin_server_name = "eveil.tptpt.net"
        }
        service = "https://traefik.kube-system.svc.cluster.local:443"
      },
      {
        service = "http_status:404"
      },
    ])
  }
  source    = "cloudflare"
  tunnel_id = "adc38d86-5a43-4cfa-9f48-c88720be7f17"

  # The gates of cerveau.tptpt.net before its ingress rules (dns-tptpt-net.tf).
  depends_on = [
    cloudflare_zero_trust_access_application.cerveau_host,
    cloudflare_zero_trust_access_application.cerveau_v1_chat,
    cloudflare_zero_trust_access_application.cerveau_relief_chat,
    cloudflare_zero_trust_access_application.cerveau_v1_embed,
    cloudflare_ruleset.tptpt_net_firewall,
  ]
}

resource "cloudflare_zero_trust_tunnel_cloudflared" "k3s" {
  account_id    = "02d1d1c280f4596af643f9f9395588d0"
  config_src    = "cloudflare"
  name          = "k3s"
  tunnel_secret = null # sensitive
}
