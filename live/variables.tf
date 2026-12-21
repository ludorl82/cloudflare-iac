# Values that stay out of the public repository. They have no default on
# purpose: `tofu validate` does not need them, and a plan without the private
# values must stop instead of proposing example values to the account.
# terraform.tfvars.example shows their shape; the real file lives in
# cloudflare-iac-private, with the files that are private as a whole (the
# personal zones, the router's resources).

# This is aws_eip.aws_node in the aws-iac repo, where it is guarded with
# prevent_destroy. A value here and not terraform_remote_state: wiring two
# roots together to read one string costs more than it is worth. If the EIP
# ever changes, change it in the private values too.
variable "aws_node_ip" {
  description = "EIP of the aws node (aws-iac: aws_eip.aws_node)."
  type        = string
}

variable "aws_node_ipv6" {
  description = "IPv6 address of the aws node (aws-iac: var.node_ipv6_address)."
  type        = string
}

variable "home_ipv4" {
  description = "Home WAN address as a /32, for the staging site's Access bypass."
  type        = string
}

variable "home_ipv6_prefix" {
  description = "Home IPv6 prefix, for the same bypass."
  type        = string
}

variable "owner_email" {
  description = "The identity the reusable Access policy lets in."
  type        = string
}

variable "dmarc_report_email" {
  description = "Mailbox that receives the DMARC aggregate reports of parola.ca."
  type        = string
}

variable "private_tunnel_hosts" {
  description = "Hostnames under tptpt.net that ride the k3s tunnel and are not named here."
  type        = set(string)
  default     = []
}

variable "private_tunnel_ingress" {
  description = "Tunnel ingress rules for those hostnames, spliced into the k3s tunnel's rule list (tunnels.tf)."
  type = list(object({
    hostname = string
    service  = string
    origin_request = optional(object({
      no_tls_verify      = bool
      origin_server_name = string
    }))
  }))
  default = []
}
