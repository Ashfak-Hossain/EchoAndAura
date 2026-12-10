# ryyvex.org: its DNS records for mail, DNSSEC and zone settings (R3 of the
# Ryyvex move, ADR-092). The other files still describe the old zone; the
# site, rules, Access and Pages move here in R5.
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

# Delete once applied (TERRAFORM.md → What is managed).
import {
  to = cloudflare_zone_dnssec.ryyvex
  id = data.cloudflare_zone.ryyvex.zone_id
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
# Exactly one _dmarc record: refuse the one Email Sending proposes.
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
