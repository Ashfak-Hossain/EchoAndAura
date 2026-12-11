# ryyvex.org: its DNS records, DNSSEC and zone settings (ADR-092). Its rules
# are in rules.tf, its sign-in gates in access.tf, the docs host in pages.tf.
# The old domain is all in old_zone.tf.
#
# Not here on purpose: what Email Routing owns and keeps read-only. That is
# the MX records on @, cf2024-1._domainkey, and the SPF record on @. A second
# SPF record on @ would make both invalid. SES doesn't need to be in it: its
# envelope sender is mail.ryyvex.org, which has its own SPF record below.
#
# Not here either: the relay Worker's hostname (wrangler makes it) and R2's
# (media). Change those in their product.
#
# prevent_destroy on every record: a record that disappears is an outage (the
# site) or mail in spam (SES, SPF, DMARC). Renaming a resource here would look
# like delete + create; use a `moved` block instead.
#
# ttl = 1 means "automatic" (Cloudflare's default; required when proxied).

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

  # The VPS (SERVER.md → The machine).
  ryyvex_server_ip = "163.128.216.30"

  # `pnpm tf:aws output ses_dkim_tokens`. Public: they are DNS names. Copied
  # rather than read from the AWS state, so a plan here never needs it.
  ryyvex_ses_dkim_tokens = toset([
    "qbpx5p6wazmzz56ccdbywlokfmmemw63",
    "lapedzlayhtf2suupvhyc75utgu3boee",
    "6dvymudmqi7wkcznefi5vdey7wbjtn42",
  ])
}

# --- Zone settings --------------------------------------------------------

# Must stay off: when on, Cloudflare rewrites addresses in the HTML and
# injects a decoder script. Our CSP blocks the script and React hydration
# fails on every page (#418). It hid nothing anyway.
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

# --- The site ---------------------------------------------------------------

# Proxied: the origin answers Cloudflare's addresses only (ADR-045).
# depends_on: the admin gate, the rules and SSL must be set before the site
# can be reached.
resource "cloudflare_dns_record" "ryyvex_a_root" {
  zone_id = local.ryyvex_zone_id
  name    = local.ryyvex_zone
  type    = "A"
  content = local.ryyvex_server_ip
  ttl     = 1
  proxied = true

  depends_on = [
    cloudflare_zero_trust_access_application.admin,
    cloudflare_ruleset.ryyvex_waf_custom,
    cloudflare_ruleset.ryyvex_rate_limit,
    cloudflare_zone_setting.ryyvex_ssl,
    cloudflare_zone_setting.ryyvex_always_use_https,
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# Never reaches the server: the redirect in rules.tf answers it.
resource "cloudflare_dns_record" "ryyvex_cname_www" {
  zone_id = local.ryyvex_zone_id
  name    = "www.${local.ryyvex_zone}"
  type    = "CNAME"
  content = local.ryyvex_zone
  ttl     = 1
  proxied = true

  depends_on = [cloudflare_ruleset.ryyvex_redirect]

  lifecycle {
    prevent_destroy = true
  }
}

# Pages' domain API does not create DNS. The hostname is attached first:
# pointing a CNAME at Pages without that can return HTTP 522.
resource "cloudflare_dns_record" "ryyvex_cname_docs" {
  zone_id = local.ryyvex_zone_id
  name    = "docs.${local.ryyvex_zone}"
  type    = "CNAME"
  content = cloudflare_pages_project.ryyvex_docs.subdomain
  ttl     = 1
  proxied = true

  depends_on = [cloudflare_pages_domain.ryyvex_docs]

  lifecycle {
    prevent_destroy = true
  }
}

# --- The Dokploy dashboard --------------------------------------------------

# Proxied: the origin answers Cloudflare's addresses only (ADR-045).
# depends_on: the sign-in gate and SSL must be set before the address exists.
resource "cloudflare_dns_record" "ryyvex_a_deploy" {
  zone_id = local.ryyvex_zone_id
  name    = local.ryyvex_deploy_host
  type    = "A"
  content = local.ryyvex_server_ip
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
