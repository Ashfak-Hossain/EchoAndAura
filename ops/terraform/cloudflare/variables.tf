# Not secrets, but kept out of the public repo like the AWS account id.
# Set in .env as TF_VAR_cloudflare_account_id and TF_VAR_cloudflare_zone_id.
variable "cloudflare_account_id" {
  description = "Cloudflare account id (dashboard → the account → Overview, right column)."
  type        = string
}

variable "cloudflare_zone_id" {
  description = "Zone id of the old domain, echoandaura.com, until R6 (dashboard → the domain → Overview, right column)."
  type        = string
}

# The old docs host only, until R6 removes it. Keep it true: prevent_destroy
# refuses to remove the hostname.
variable "docs_custom_domain_enabled" {
  description = "Keep the old docs hostname attached (old_zone.tf)."
  type        = bool
  default     = false
}

# Who may pass Cloudflare Access (ADR-050). Real addresses: kept out of the
# public repo, set in .env as JSON lists, e.g.
#   TF_VAR_access_admin_emails='["dev@example.com","raj@example.com"]'
# Order matters only to keep the plan quiet: Cloudflare stores the list as given.
variable "access_admin_emails" {
  description = "May pass the Admin gate (ryyvex.org/admin): the developer and Raj."
  type        = list(string)
  sensitive   = true
}

variable "access_developer_emails" {
  description = "May pass the Dokploy gate (deploy.ryyvex.org): the developer and Raj."
  type        = list(string)
  sensitive   = true
}
