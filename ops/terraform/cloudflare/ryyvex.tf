# ryyvex.org: its DNS records for mail, DNSSEC and zone settings (R3 of the
# Ryyvex move, ADR-092), and the Dokploy dashboard's address (R4). The other
# files still describe the old zone, except the dashboard's gate in
# access.tf; the site, the other rules and Pages move here in R5.
#
# Not here on purpose: what Email Routing owns and keeps read-only. That is
# the MX records on @, cf2024-1._domainkey, and the SPF record on @. A second
# SPF record on @ would make both invalid. SES doesn't need to be in it: its
# envelope sender is mail.ryyvex.org, which has its own SPF record below.
#
# prevent_destroy for the same reason as in dns.tf. ttl = 1 means "automatic".

# By name, so the zone id needs no variable, GitHub secret or public line.
data "cloudflare_zone" "ryyvex" {
  filter = {
    name = "ryyvex.org"
  }
}

locals {
  ryyvex_zone    = "ryyvex.org"
  ryyvex_zone_id = data.cloudflare_zone.ryyvex.zone_id

  # The Dokploy dashboard and its API (GitHub's deploy call).
  ryyvex_deploy_host = "deploy.${local.ryyvex_zone}"

  # `pnpm tf:aws output ses_dkim_tokens`. Public: they are DNS names. Copied
  # rather than read from the AWS state, so a plan here never needs it.
  ryyvex_ses_dkim_tokens = toset([
    "qbpx5p6wazmzz56ccdbywlokfmmemw63",
    "lapedzlayhtf2suupvhyc75utgu3boee",
    "6dvymudmqi7wkcznefi5vdey7wbjtn42",
  ])
}

# --- Zone settings --------------------------------------------------------

# Must stay off, for the reason in zone.tf: it breaks our pages.
resource "cloudflare_zone_setting" "ryyvex_email_obfuscation" {
  zone_id    = local.ryyvex_zone_id
  setting_id = "email_obfuscation"
  value      = "off"
}

# Full (strict): Cloudflare talks HTTPS to the server and checks its
# certificate. Never "flexible": plain HTTP to the server, which redirects
# to HTTPS, and browsers loop (SERVER.md § 13).
resource "cloudflare_zone_setting" "ryyvex_ssl" {
  zone_id    = local.ryyvex_zone_id
  setting_id = "ssl"
  value      = "strict"
}

# Must stay off: Let's Encrypt asks over plain HTTP, and an upgraded request
# would miss the answer Traefik gives there. Traefik redirects to HTTPS.
resource "cloudflare_zone_setting" "ryyvex_always_use_https" {
  zone_id    = local.ryyvex_zone_id
  setting_id = "always_use_https"
  value      = "off"
}

# Switched on in the dashboard, then imported: a new zone answers "pending"
# until its DS record is published, and creating it here could fail halfway.
# Destroying this resource switches DNSSEC off; hence prevent_destroy.
resource "cloudflare_zone_dnssec" "ryyvex" {
  zone_id = local.ryyvex_zone_id
  status  = "active"

  lifecycle {
    prevent_destroy = true
  }
}

# --- The Dokploy dashboard --------------------------------------------------

# Terraform owns the whole list, as in rules.tf. R5 adds the other rules.
resource "cloudflare_ruleset" "ryyvex_waf_custom" {
  zone_id = local.ryyvex_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_firewall_custom"

  rules = [
    # GitHub's deploy call is a script, not a browser; a challenge would fail
    # every deploy. Dokploy's API key and Access still guard it (ADR-045, 050).
    {
      ref         = "deploy_api_no_challenges"
      description = "deploy API - no challenges"
      expression  = "(http.host eq \"${local.ryyvex_deploy_host}\" and starts_with(http.request.uri.path, \"/api/\"))"
      action      = "skip"
      action_parameters = {
        ruleset  = "current"
        products = ["bic", "securityLevel", "uaBlock"]
      }
      logging = {
        enabled = true
      }
      enabled = true
    },
    # Access leaves this path open for Let's Encrypt, which asks over plain
    # HTTP and is answered by Traefik. Over HTTPS the path would reach
    # Dokploy itself with no sign-in in front, so it is refused (ADR-093).
    {
      ref         = "deploy_certificate_check_http_only"
      description = "deploy - certificate check over http only"
      expression  = "(http.host eq \"${local.ryyvex_deploy_host}\" and ssl and starts_with(lower(http.request.uri.path), \"/.well-known/acme-challenge\"))"
      action      = "block"
      enabled     = true
    },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# Proxied: the origin answers Cloudflare's addresses only (ADR-045).
# depends_on: the sign-in gate and SSL must be set before the address exists.
resource "cloudflare_dns_record" "ryyvex_a_deploy" {
  zone_id = local.ryyvex_zone_id
  name    = local.ryyvex_deploy_host
  type    = "A"
  content = "163.128.216.30"
  ttl     = 1
  proxied = true

  depends_on = [
    cloudflare_zero_trust_access_application.dokploy,
    cloudflare_zero_trust_access_application.dokploy_certificate,
    cloudflare_ruleset.ryyvex_waf_custom,
    cloudflare_zone_setting.ryyvex_ssl,
    cloudflare_zone_setting.ryyvex_always_use_https,
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# --- SES (outbound mail rollback, ADR-057) ---------------------------------
# DNS only: proxying a DKIM CNAME or an MX host breaks it silently.

# Easy DKIM: SES signs as ryyvex.org with keys these publish.
# Losing one = Gmail spam folder within hours.
resource "cloudflare_dns_record" "ryyvex_ses_dkim" {
  for_each = local.ryyvex_ses_dkim_tokens

  zone_id = local.ryyvex_zone_id
  name    = "${each.key}._domainkey.${local.ryyvex_zone}"
  type    = "CNAME"
  content = "${each.key}.dkim.amazonses.com"
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# Custom MAIL FROM: bounces return to SES, and SPF aligns on mail.
resource "cloudflare_dns_record" "ryyvex_mail_mx" {
  zone_id  = local.ryyvex_zone_id
  name     = "mail.${local.ryyvex_zone}"
  type     = "MX"
  content  = "feedback-smtp.ap-south-1.amazonses.com"
  priority = 10
  ttl      = 1
  proxied  = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "ryyvex_mail_spf" {
  zone_id = local.ryyvex_zone_id
  name    = "mail.${local.ryyvex_zone}"
  type    = "TXT"
  content = "\"v=spf1 include:amazonses.com ~all\""
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# --- Domain-wide mail policy ------------------------------------------------

# Report only for now; tighten to p=quarantine (CLOUDFLARE.md runbook).
# Exactly one _dmarc record. Onboarding Email Sending proposes p=reject and
# can't leave it out: check afterwards that it did not replace this one.
resource "cloudflare_dns_record" "ryyvex_dmarc" {
  zone_id = local.ryyvex_zone_id
  name    = "_dmarc.${local.ryyvex_zone}"
  type    = "TXT"
  content = "\"v=DMARC1; p=none; rua=mailto:support@ryyvex.org\""
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}
