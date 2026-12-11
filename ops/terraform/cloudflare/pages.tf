# ADR-065: Terraform owns the hosting container; CI uploads checked static
# files. No `source` means Direct Upload, not a second build in Cloudflare.
# Never add app credentials or Functions bindings to this project.
resource "cloudflare_pages_project" "ryyvex_docs" {
  account_id        = var.cloudflare_account_id
  name              = "ryyvex-docs"
  production_branch = "main"

  lifecycle {
    prevent_destroy = true
  }
}

# Attaching the hostname does NOT create its DNS record; ryyvex.tf owns that
# one, after this (provider 5.26.0).
resource "cloudflare_pages_domain" "ryyvex_docs" {
  account_id   = var.cloudflare_account_id
  project_name = cloudflare_pages_project.ryyvex_docs.name
  name         = "docs.${local.ryyvex_zone}"

  lifecycle {
    prevent_destroy = true
  }
}
