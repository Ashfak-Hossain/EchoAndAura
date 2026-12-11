# ryyvex.org's rule sets (CLOUDFLARE.md → Security rules, Rate limiting, Cache rules).
#
# A ruleset is one whole list per phase: Terraform owns every rule in it,
# in this order. A rule added in the dashboard is removed by the next apply.
#
# `ref` is each rule's stable name. Keep it when editing a rule; a new ref
# means Cloudflare deletes the rule and makes a new one.

# --- WAF custom rules (free plan: 5) --------------------------------------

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
    # Bots probing for WordPress, PHP and leaked files. The app has none of
    # these; refusing them at the edge keeps them off the server.
    {
      ref         = "block_scanners"
      description = "block scanners"
      expression  = "(http.host eq \"ryyvex.org\" and (starts_with(http.request.uri.path, \"/wp-\") or ends_with(http.request.uri.path, \".php\") or starts_with(http.request.uri.path, \"/.env\") or starts_with(http.request.uri.path, \"/.git\")))"
      action      = "block"
      enabled     = true
    },
    # OFF. Switch on only during a flood from abroad (RUNBOOK → The site is
    # under attack): set enabled = true, apply; false again afterwards.
    {
      ref         = "emergency_outside_bangladesh"
      description = "emergency - outside Bangladesh"
      expression  = "(http.host eq \"ryyvex.org\" and ip.src.country ne \"BD\" and not starts_with(http.request.uri.path, \"/_next/\"))"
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
resource "cloudflare_ruleset" "ryyvex_rate_limit" {
  zone_id = local.ryyvex_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_ratelimit"

  rules = [
    {
      ref         = "requests_per_address"
      description = "requests per address"
      # Static docs run on Pages, not the VPS this rule protects. Exclude
      # only this exact host; keep all other hosts and the existing budget.
      expression = "(http.host ne \"docs.ryyvex.org\" and not starts_with(http.request.uri.path, \"/_next/\"))"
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
resource "cloudflare_ruleset" "ryyvex_cache" {
  zone_id = local.ryyvex_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_cache_settings"

  rules = [
    {
      ref         = "public_pages"
      description = "public pages for anonymous visitors"
      expression  = "(http.host eq \"ryyvex.org\" and not http.cookie contains \"better-auth\" and (http.request.uri.path in {\"/\" \"/events\" \"/archive\" \"/about\" \"/faq\" \"/terms\" \"/privacy\" \"/refund\" \"/contact\"} or (starts_with(http.request.uri.path, \"/events/\") and not ends_with(http.request.uri.path, \"/register\"))))"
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

# --- Redirect rules ------------------------------------------------------

# One address for the site: www.ryyvex.org/<path> → ryyvex.org/<path>,
# permanently (301), query string kept. SITE_URL and canonical URLs name
# the bare domain. The www CNAME (ryyvex.tf) must stay proxied, or this rule
# never sees the request.
resource "cloudflare_ruleset" "ryyvex_redirect" {
  zone_id = local.ryyvex_zone_id
  name    = "default"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [
    {
      ref         = "www_to_root"
      description = "Redirect from WWW to root"
      expression  = "(http.host eq \"www.ryyvex.org\")"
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
  ]

  lifecycle {
    prevent_destroy = true
  }
}
