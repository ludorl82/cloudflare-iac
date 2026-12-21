# cloudflare-iac

OpenTofu configuration for the Cloudflare account behind `telepitpit.com` and
friends.

The working repository, public since December 2026. What stays private (a few
addresses and mailboxes, the personal zones, the router's resources) lives in
`cloudflare-iac-private`, which is also what deploys; the shape of the values
is in `live/terraform.tfvars.example`. Companion to the writing on
[labodeludo.dev](https://labodeludo.dev/); siblings:
[nixos-iac](https://github.com/ludorl82/nixos-iac),
[k3s-iac](https://github.com/ludorl82/k3s-iac),
[aws-iac](https://github.com/ludorl82/aws-iac).

**Status: ALL PHASES applied and converged** — 105 records across all 12
non-empty zones (2026-07-26). Six parked zones and tptpt.in have zero records
(tptpt.in deliberately: private zone, pfSense-only). Access apps (11), tunnels
(2) and rulesets are readable with the general token — phases 2-4 await.

## Why this is separate from `aws-iac`

Different credentials, different blast radius, different change cadence. A bad
apply here takes down every hostname — including the tunnel the cluster depends
on — so it gets its own state, its own lock and its own apply boundary.

State lives in the **same S3 bucket** as `aws-iac` (`tfstate-telepitpit-com`)
under a different key. That means this root needs AWS credentials for state
access only; it manages nothing in AWS.

## Getting started

```sh
nix develop
# kp-get is not on the console: it lives on worker2.
export CLOUDFLARE_API_TOKEN=$(ssh -n worker2.tptpt.in 'kp-get "Cloudflare General Token"')

cd live
tofu init
```

The token is read from the environment. There is no `api_token` argument in
`providers.tf` on purpose — that is how tokens end up in git.

## Adopting a zone

```sh
export CLOUDFLARE_API_TOKEN=...
./scripts/gen-dns-imports.sh tptpt.in > live/imports-dns-tptpt-in.tf
cd live
tofu plan -generate-config-out=generated.tf
```

Review `generated.tf`, fold it into a real file, delete the generated one (it is
gitignored so it cannot be committed raw), and confirm `tofu plan` is empty
before moving on.

## Pre-commit hook

`hooks/pre-commit` runs on every commit once `core.hooksPath` points at
`hooks/` — `nix develop` sets that for you, or `git config core.hooksPath hooks`.

Checks staged content for files that must never be committed (`*.tfstate`,
`*.tfvars`, `.terraform/`, keys), credential shapes (including a literal
`api_token` in a provider block — the thing `providers.tf` deliberately avoids),
`tofu fmt`/`validate`, and shell/JSON/YAML syntax.

Bypass with `git commit --no-verify` when you genuinely need to.

Identical to the copy in `aws-iac`. If it grows much further it should move to a
shared flake input rather than being maintained twice.

## CI: check here, plan and apply in the private repository

This repository is public and holds no credential and no private value.

- **Here, `check.yml`**: `tofu fmt`, `tofu validate`, the Workers' tests,
  `topology.json` up to date, and no values file committed. It never plans: a
  plan prints the values, and the logs of a public repository are public.
- **`cloudflare-iac-private`** holds `public.pin` (a commit of this
  repository), `live/private.auto.tfvars` (the values of `live/variables.tf`),
  the files that are private as a whole (the personal zones, the router's
  resources, the fixtures of the table updater) and the `plan`, `apply` and
  `drift` workflows. Each checks out this repository at the pin, lays its
  `live/` over this one's and runs there.
- A merge here changes nothing at Cloudflare until the pin advances. A job on
  the lab's console advances it within minutes; the push runs `apply`, which
  re-plans and applies — unless the plan contains **any destroy**, in which
  case the job fails and waits for a human.
- To read a plan before merging: `gh workflow run plan.yml -R
  ludorl82/cloudflare-iac-private -f ref=<commit or branch of this repository>`.

The OIDC roles (in `aws-iac`) trust `cloudflare-iac-private` only, and the
Cloudflare token is a secret of that repository.

## lyn.cx — raccourcisseur d'URL public

Worker `lyn` (`live/workers/lyn/`, `live/workers-lyn.tf`) : liens courts sur lyn.cx (KV), lyncx.com renvoie au
formulaire `tu.pitonnes.ca/lien-court`. Protections et secrets à poser à la main : en-têtes de
`workers/lyn/index.js` et `workers-lyn.tf`. Tests : `node live/workers/lyn/test.mjs` (en CI).

## Phases

| # | Scope | Status |
|---|---|---|
| 1 | DNS records, all zones | **applied** |
| 2 | Access applications (11; policy rules dashboard-managed, see access-apps.tf) | **applied** |
| 3 | Both tunnels + remote ingress configs | **applied** |
| 4 | Custom rulesets (4: WebDAV protections, challenges) | **applied** |

Start with the **smallest zone**, not the most important one, to shake out the
workflow before touching anything load-bearing.

## Warnings worth reading before phase 1

- **DNS here is authoritative for a homelab that needs DNS to boot.** Phase 1
  touches every record in a zone. A botched apply is a full outage with no
  console to fall back on. Import in small batches; never let a plan you do not
  fully understand reach `apply`.
- **`tptpt.in` and `tptpt.net` are parallel zones** — same hostnames, private
  IPs in one and public in the other. They will look confusingly similar in
  diffs. Keep them in separate files and separate PRs.
- **Provider v5 is a rewrite.** Schemas changed a lot from v4 and most examples
  online are still v4. Registry docs only.
- **Rulesets are the hard part.** The July 2026 WebDAV lockout ended with
  ruleset edits being made through the dashboard because the API path was
  painful. Leaving a ruleset dashboard-managed with a comment saying so is a
  legitimate outcome — better than a half-adopted ruleset that fights every
  plan. Do these last, if at all.
- **Zone-scoped tokens report zero accounts** on `/accounts`. That is a false
  negative, not a broken token or a wrong account id.

## Not managed here

- `lrl.io` DNS — that zone is in **Route53**, not Cloudflare. It belongs to
  `aws-iac` phase 5, along with its CloudFront distribution.
