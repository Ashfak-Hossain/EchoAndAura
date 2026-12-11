# echoandaura.com, the old domain (ADR-092). It only redirects to ryyvex.org
# now; everything else here is left over and goes in R6.
#
# prevent_destroy on nearly all of it, so that a leftover is deleted on purpose
# and never by a slip.

locals {
  zone = "echoandaura.com"

  # The old server is gone, and its host can give its IP to another customer.
  # A record left there would let them serve a fake ticket site on this name,
  # with a real certificate, and receive what is sent to the old dashboard.
  # 192.0.2.1 is reserved for documentation (RFC 5737), so nobody can own it.
  # Visitors to the site never get there: the redirect to ryyvex.org (below)
  # answers first, as long as these records stay proxied.
  parked_ip = "192.0.2.1"
}

# --- The site -----------------------------------------------------------

# No site here any more: it moved to ryyvex.org (ADR-092).
resource "cloudflare_dns_record" "a_root" {
  zone_id = var.cloudflare_zone_id
  name    = local.zone
  type    = "A"
  content = local.parked_ip
  ttl     = 1
  proxied = true

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "cname_www" {
  zone_id = var.cloudflare_zone_id
  name    = "www.${local.zone}"
  type    = "CNAME"
  content = local.zone
  ttl     = 1
  proxied = true

  lifecycle {
    prevent_destroy = true
  }
}

# Pages' domain API does not create DNS. Associate the hostname first;
# pointing a CNAME at Pages without that association can return HTTP 522.
resource "cloudflare_dns_record" "cname_docs" {
  count   = var.docs_custom_domain_enabled ? 1 : 0
  zone_id = var.cloudflare_zone_id
  name    = "docs.${local.zone}"
  type    = "CNAME"
  content = cloudflare_pages_project.docs.subdomain
  ttl     = 1
  proxied = true

  depends_on = [cloudflare_pages_domain.docs]

  lifecycle {
    prevent_destroy = true
  }
}

# The old dashboard address; the dashboard is at deploy.ryyvex.org now
# (ryyvex.tf). Still behind Cloudflare Access until R6 removes both.
resource "cloudflare_dns_record" "a_deploy" {
  zone_id = var.cloudflare_zone_id
  name    = "deploy.${local.zone}"
  type    = "A"
  content = local.parked_ip
  ttl     = 1
  proxied = true

  lifecycle {
    prevent_destroy = true
  }
}

# --- SES (outbound mail rollback, ADR-057) ------------------------------
# DNS only: proxying a DKIM CNAME or an MX host breaks it silently.

# Easy DKIM: SES signs as echoandaura.com with keys these publish.
# Losing one = Gmail spam folder within hours.
resource "cloudflare_dns_record" "cname_ses_dkim_1" {
  zone_id = var.cloudflare_zone_id
  name    = "tiqho3f6k6gqjjucwewakfvqyjmiu46q._domainkey.${local.zone}"
  type    = "CNAME"
  content = "tiqho3f6k6gqjjucwewakfvqyjmiu46q.dkim.amazonses.com"
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "cname_ses_dkim_2" {
  zone_id = var.cloudflare_zone_id
  name    = "bjtddvusgm23hci2bzarxllb7py7l7kk._domainkey.${local.zone}"
  type    = "CNAME"
  content = "bjtddvusgm23hci2bzarxllb7py7l7kk.dkim.amazonses.com"
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "cname_ses_dkim_3" {
  zone_id = var.cloudflare_zone_id
  name    = "tsrr3pkudaqmrgu7hdfft4camf656gro._domainkey.${local.zone}"
  type    = "CNAME"
  content = "tsrr3pkudaqmrgu7hdfft4camf656gro.dkim.amazonses.com"
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# Custom MAIL FROM: bounces return to SES, and SPF aligns on mail.
resource "cloudflare_dns_record" "mx_mail_ses" {
  zone_id  = var.cloudflare_zone_id
  name     = "mail.${local.zone}"
  type     = "MX"
  content  = "feedback-smtp.ap-south-1.amazonses.com"
  priority = 10
  ttl      = 1
  proxied  = false

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_dns_record" "txt_spf_mail" {
  zone_id = var.cloudflare_zone_id
  name    = "mail.${local.zone}"
  type    = "TXT"
  content = "\"v=spf1 include:amazonses.com ~all\""
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# --- Domain-wide mail policy ----------------------------------------------

# ONE SPF record on @ only: Cloudflare Email Routing and SES. Merge into
# this one; a second SPF record makes both invalid.
resource "cloudflare_dns_record" "txt_spf_root" {
  zone_id = var.cloudflare_zone_id
  name    = local.zone
  type    = "TXT"
  content = "\"v=spf1 include:_spf.mx.cloudflare.net include:amazonses.com ~all\""
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# Report only for now; tighten to p=quarantine (CLOUDFLARE.md runbook).
resource "cloudflare_dns_record" "txt_dmarc" {
  zone_id = var.cloudflare_zone_id
  name    = "_dmarc.${local.zone}"
  type    = "TXT"
  content = "\"v=DMARC1; p=none; rua=mailto:hello@echoandaura.com\""
  ttl     = 1
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# --- Search engines (ADR-042) -------------------------------------------

# Google Search Console's proof of ownership; Bing imported from it.
# Deleting it drops Search Console access.
resource "cloudflare_dns_record" "txt_google_site_verification" {
  zone_id = var.cloudflare_zone_id
  name    = local.zone
  type    = "TXT"
  content = "\"google-site-verification=S3DYisjK96_Pj68G62eYa0CZZ3q8k8pM1_e4FaRmDWU\""
  ttl     = 3600
  proxied = false

  lifecycle {
    prevent_destroy = true
  }
}

# --- Zone settings ----------------------------------------------------------

# Must stay off: when on, Cloudflare rewrites addresses in the HTML and
# injects a decoder script. Our CSP blocks the script and React hydration
# fails on every page (#418). It hid nothing anyway.
resource "cloudflare_zone_setting" "email_obfuscation" {
  zone_id    = var.cloudflare_zone_id
  setting_id = "email_obfuscation"
  value      = "off"
}

# Signs our DNS answers so nobody can forge them on the way to a visitor.
# The registrar is Cloudflare, so the DS record is published for us.
# Destroying this resource switches DNSSEC off; hence prevent_destroy.
resource "cloudflare_zone_dnssec" "this" {
  zone_id = var.cloudflare_zone_id
  status  = "active"

  lifecycle {
    prevent_destroy = true
  }
}

# --- Redirect to ryyvex.org -------------------------------------------------

# The old site and docs go to the same path on the new ones, permanently (301),
# query string kept, until the domain expires on 2027-09-18. The records above
# must stay proxied, or these rules never see the request.
resource "cloudflare_ruleset" "redirect" {
  zone_id = var.cloudflare_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [
    {
      ref         = "1285be0cf6e547c7ab541a8dd1a79b2d"
      description = "the site moved to ryyvex.org"
      expression  = "(http.host in {\"echoandaura.com\" \"www.echoandaura.com\"})"
      action      = "redirect"
      action_parameters = {
        from_value = {
          status_code           = 301
          preserve_query_string = true
          target_url = {
            expression = "concat(\"https://ryyvex.org\", http.request.uri.path)"
          }
        }
      }
      enabled = true
    },
    {
      ref         = "docs_moved_to_ryyvex"
      description = "the docs moved to docs.ryyvex.org"
      expression  = "(http.host eq \"docs.echoandaura.com\")"
      action      = "redirect"
      action_parameters = {
        from_value = {
          status_code           = 301
          preserve_query_string = true
          target_url = {
            expression = "concat(\"https://docs.ryyvex.org\", http.request.uri.path)"
          }
        }
      }
      enabled = true
    },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# --- Left over: rules for a site that is no longer here -------------------

# --- WAF custom rules (free plan: 5) --------------------------------------

resource "cloudflare_ruleset" "waf_custom" {
  zone_id = var.cloudflare_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_firewall_custom"

  rules = [
    # GitHub's deploy call is a script, not a browser; a challenge would fail
    # every deploy. Dokploy's API key and Access still guard it (ADR-045, 050).
    {
      ref         = "733eb5f5d1ea44c69b7ab0c4ba860a64"
      description = "deploy API - no challenges"
      expression  = "(http.host eq \"deploy.echoandaura.com\" and starts_with(http.request.uri.path, \"/api/\"))"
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
    # Bots probing for WordPress, PHP and leaked files. The app has none of
    # these; refusing them at the edge keeps them off the server.
    {
      ref         = "3dfc9dc6aa034558bbbdbb0e07b9ecfe"
      description = "block scanners"
      expression  = "(http.host eq \"echoandaura.com\" and (starts_with(http.request.uri.path, \"/wp-\") or ends_with(http.request.uri.path, \".php\") or starts_with(http.request.uri.path, \"/.env\") or starts_with(http.request.uri.path, \"/.git\")))"
      action      = "block"
      enabled     = true
    },
    # OFF. Switch on only during a flood from abroad (RUNBOOK → The site is
    # under attack): set enabled = true, apply; false again afterwards.
    {
      ref         = "4a6e74087b3c48c1ba897be4b0b221f8"
      description = "emergency - outside Bangladesh"
      expression  = "(http.host eq \"echoandaura.com\" and ip.src.country ne \"BD\" and not starts_with(http.request.uri.path, \"/_next/\"))"
      action      = "managed_challenge"
      enabled     = false
    },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# --- Rate limiting (ADR-047; free plan: 1 rule, 10 s windows) -------------

# One address flooding the site would take the server's in-flight budget
# (SERVER.md § 21) from everyone else. 150 / 10 s sits well above one
# person, since many buyers share an address on mobile networks (CGNAT).
resource "cloudflare_ruleset" "rate_limit" {
  zone_id = var.cloudflare_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_ratelimit"

  rules = [
    {
      ref         = "447e5eb3e18943dda0ad2894e1ee2a2f"
      description = "requests per address"
      # Static docs run on Pages, not the VPS this rule protects. Exclude
      # only this exact host; keep all other hosts and the existing budget.
      expression = "(http.host ne \"docs.echoandaura.com\" and not starts_with(http.request.uri.path, \"/_next/\"))"
      action     = "block"
      ratelimit = {
        characteristics     = ["ip.src", "cf.colo.id"]
        period              = 10
        requests_per_period = 150
        mitigation_timeout  = 10
      }
      enabled = true
    },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# --- Cache rules (ADR-056) -------------------------------------------------

# Public pages from the edge for 30 s, anonymous visitors only. A path goes
# in the list only if it renders the same for everyone and sets no cookie.
# Never /register, /orders, /tickets, /account, /admin, /door or /api.
resource "cloudflare_ruleset" "cache" {
  zone_id = var.cloudflare_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_cache_settings"

  rules = [
    {
      ref         = "a902ea223bb7454385e0c9f4cf2d54c6"
      description = "public pages for anonymous visitors"
      expression  = "(http.host eq \"echoandaura.com\" and not http.cookie contains \"better-auth\" and (http.request.uri.path in {\"/\" \"/events\" \"/archive\" \"/about\" \"/faq\" \"/terms\" \"/privacy\" \"/refund\" \"/contact\"} or (starts_with(http.request.uri.path, \"/events/\") and not ends_with(http.request.uri.path, \"/register\"))))"
      action      = "set_cache_settings"
      action_parameters = {
        cache = true
        edge_ttl = {
          mode    = "override_origin"
          default = 30
          # An error page is never kept.
          status_code_ttl = [
            {
              status_code_range = {
                from = 500
                to   = 526
              }
              value = 0
            },
          ]
        }
        # Browsers still get the origin's no-store.
        browser_ttl = {
          mode = "respect_origin"
        }
      }
      enabled = true
    },
  ]

  lifecycle {
    prevent_destroy = true
  }
}

# --- Left over: the docs host and Web Analytics -----------------------------

resource "cloudflare_pages_project" "docs" {
  account_id        = var.cloudflare_account_id
  name              = "echoandaura-docs"
  production_branch = "main"

  lifecycle {
    prevent_destroy = true
  }
}

# Attaching the hostname does NOT create its DNS record; cname_docs above is
# that one, after this (provider 5.26.0).
resource "cloudflare_pages_domain" "docs" {
  count        = var.docs_custom_domain_enabled ? 1 : 0
  account_id   = var.cloudflare_account_id
  project_name = cloudflare_pages_project.docs.name
  name         = "docs.${local.zone}"

  lifecycle {
    prevent_destroy = true
  }
}

resource "cloudflare_web_analytics_site" "site" {
  account_id   = var.cloudflare_account_id
  zone_tag     = var.cloudflare_zone_id
  auto_install = false

  lifecycle {
    prevent_destroy = true
  }
}
