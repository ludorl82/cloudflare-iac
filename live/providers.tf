# The provider reads CLOUDFLARE_API_TOKEN from the environment. Do not add an
# api_token argument here — that is how tokens end up in git.
provider "cloudflare" {}

variable "account_id" {
  description = "Cloudflare account id"
  type        = string

  # Taken from existing notes; verify with
  #   curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  #     https://api.cloudflare.com/client/v4/accounts | jq '.result[].id'
  # A zone-scoped token returns zero accounts here, which is a false negative —
  # it does not mean the id is wrong.
  default = "02d1d1c280f4596af643f9f9395588d0"
}
