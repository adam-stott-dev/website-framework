# Zone-wide Cloudflare settings and rules for every environment of a site.
# Cloudflare allows one ruleset per phase in a zone, so all hostnames are
# managed here together. Everything used works on the free plan.

variable "zone_id" {
  type = string
}

variable "site_hostnames" {
  description = "Hostnames that serve pages (all environments, plus previews)."
  type        = list(string)
}

variable "server_sites" {
  description = "The site hostnames whose pages are rendered on request, with the S3 website endpoint their assets come from. The rest are static and served from S3."
  type        = map(object({ asset_host = string }))
  default     = {}
}

variable "server_asset_paths" {
  description = "Paths on server-rendered sites that come from S3. One ending in / matches everything under it."
  type        = list(string)
  default     = ["/_astro/"]
}

variable "origin_secrets" {
  description = "For each server-rendered hostname, the secret Cloudflare adds to requests so the origin knows they came through it."
  type        = map(string)
  default     = {}
  sensitive   = true
}

variable "api_hostnames" {
  type = list(string)
}

variable "indexable_hostnames" {
  description = "Hostnames search engines may index (production). Every other site and API host gets X-Robots-Tag: noindex."
  type        = list(string)
}

variable "rate_limited_paths" {
  description = "Paths with a per-IP rate limit, such as API routes that send email or write data. The free plan matches on path only."
  type        = list(string)
  default     = ["/contact"]
}

variable "rate_limit_requests" {
  description = "Requests allowed per IP per 10 seconds on rate-limited paths (the free plan counts over 10 seconds)."
  type        = number
  default     = 5
}

variable "redirects" {
  description = "Redirects for site hosts. `from` is a path, or a path ending in * to match everything under it (the matched part replaces $${1} in `to`). The free plan allows 10 redirect rules, one of which maintenance mode uses."
  type = list(object({
    from   = string
    to     = string
    status = optional(number, 301)
  }))
  default = []
}

variable "maintenance_hostnames" {
  description = "Site hostnames in maintenance mode: every page redirects (302) to maintenance_path until this is empty again."
  type        = list(string)
  default     = []
}

variable "maintenance_path" {
  type    = string
  default = "/maintenance/"
}

variable "manage_zone_settings" {
  description = "Set TLS and HTTPS settings for the whole zone. Turn off if the zone hosts other things with other needs."
  type        = bool
  default     = true
}

variable "content_security_policy" {
  description = "Content-Security-Policy for site pages, or null to leave it out."
  type        = string
  default     = null
}

locals {
  static_hostnames = [for h in var.site_hostnames : h if !contains(keys(var.server_sites), h)]
  static_set       = join(" ", [for h in local.static_hostnames : "${local.quote}${h}${local.quote}"])

  # Matches the paths S3 serves for server-rendered sites.
  asset_files = [for p in var.server_asset_paths : p if !endswith(p, "/")]
  asset_expression = join(" or ", concat(
    [for p in var.server_asset_paths : "starts_with(http.request.uri.path, \"${p}\")" if endswith(p, "/")],
    length(local.asset_files) == 0 ? [] : ["http.request.uri.path in {${join(" ", [for p in local.asset_files : "${local.quote}${p}${local.quote}"])}}"],
  ))
}

locals {
  quote     = "\""
  site_set  = join(" ", [for h in var.site_hostnames : "${local.quote}${h}${local.quote}"])
  api_set   = join(" ", [for h in var.api_hostnames : "${local.quote}${h}${local.quote}"])
  noindex   = [for h in concat(var.site_hostnames, var.api_hostnames) : h if !contains(var.indexable_hostnames, h)]
  noidx_set = join(" ", [for h in local.noindex : "${local.quote}${h}${local.quote}"])
  path_set  = join(" ", [for p in var.rate_limited_paths : "${local.quote}${p}${local.quote}"])

  security_headers = merge(
    {
      "Strict-Transport-Security" = { operation = "set", value = "max-age=31536000; includeSubDomains" }
      "X-Content-Type-Options"    = { operation = "set", value = "nosniff" }
      "X-Frame-Options"           = { operation = "set", value = "SAMEORIGIN" }
      "Referrer-Policy"           = { operation = "set", value = "strict-origin-when-cross-origin" }
      "Permissions-Policy"        = { operation = "set", value = "camera=(), microphone=(), geolocation=(), interest-cohort=()" }
    },
    var.content_security_policy == null ? {} : {
      "Content-Security-Policy" = { operation = "set", value = var.content_security_policy }
    },
  )

  zone_settings = var.manage_zone_settings ? {
    ssl                      = "strict" # Cloudflare checks the origin's certificate (API Gateway, ACM).
    always_use_https         = "on"
    min_tls_version          = "1.2"
    tls_1_3                  = "on"
    automatic_https_rewrites = "on"
    http3                    = "on"
  } : {}
}

resource "cloudflare_zone_setting" "this" {
  for_each   = local.zone_settings
  zone_id    = var.zone_id
  setting_id = each.key
  value      = each.value
}

# S3 website endpoints only speak HTTP, so Cloudflare talks to them over HTTP.
# Visitors still only ever use HTTPS (always_use_https), and the bucket only
# accepts Cloudflare's IPs.
#
# Server-rendered sites aren't listed: API Gateway has a certificate, and Cloud
# Connector picks the right mode for the assets it sends to S3.
resource "cloudflare_ruleset" "config" {
  zone_id     = var.zone_id
  name        = "Website framework: configuration rules"
  description = "Origin SSL mode for S3-hosted sites"
  kind        = "zone"
  phase       = "http_config_settings"
  rules = [for set in compact([local.static_set]) : {
    ref               = "s3_origin_ssl"
    description       = "S3 website origins are HTTP only"
    expression        = "(http.host in {${set}})"
    action            = "set_config"
    action_parameters = { ssl = "flexible" }
    enabled           = true
  }]
}

# Cache HTML at the edge as well as assets, honouring the Cache-Control headers
# the deploy sets (s-maxage for HTML, a year for hashed assets). The deploy
# purges each hostname afterwards, so new pages show at once.
resource "cloudflare_ruleset" "cache" {
  zone_id     = var.zone_id
  name        = "Website framework: cache rules"
  description = "Edge caching for static sites"
  kind        = "zone"
  phase       = "http_request_cache_settings"
  rules = concat(
    [for set in compact([local.static_set]) : {
      ref         = "cache_static_sites"
      description = "Cache everything on static site hosts, respecting origin headers"
      expression  = "(http.host in {${set}})"
      action      = "set_cache_settings"
      action_parameters = {
        cache       = true
        edge_ttl    = { mode = "respect_origin" }
        browser_ttl = { mode = "respect_origin" }
      }
      enabled = true
    }],
    [for set in compact([local.api_set]) : {
      ref               = "bypass_api"
      description       = "Never cache API responses"
      expression        = "(http.host in {${set}})"
      action            = "set_cache_settings"
      action_parameters = { cache = false }
      enabled           = true
    }],
  )
}

resource "cloudflare_ruleset" "response_headers" {
  zone_id     = var.zone_id
  name        = "Website framework: response headers"
  description = "Security headers, and noindex outside production"
  kind        = "zone"
  phase       = "http_response_headers_transform"
  rules = concat(
    [{
      ref               = "security_headers"
      description       = "Security headers on site pages"
      expression        = "(http.host in {${local.site_set}})"
      action            = "rewrite"
      action_parameters = { headers = local.security_headers }
      enabled           = true
    }],
    length(local.noindex) == 0 ? [] : [{
      ref         = "noindex_non_prod"
      description = "Keep dev, staging and previews out of search results"
      expression  = "(http.host in {${local.noidx_set}})"
      action      = "rewrite"
      action_parameters = {
        headers = { "X-Robots-Tag" = { operation = "set", value = "noindex, nofollow" } }
      }
      enabled = true
    }],
  )
}

# Custom WAF rules (the free plan allows five). Cloudflare's free managed
# ruleset also runs on every request.
resource "cloudflare_ruleset" "waf" {
  zone_id     = var.zone_id
  name        = "Website framework: WAF custom rules"
  description = "Cheap protection for static sites and the API"
  kind        = "zone"
  phase       = "http_request_firewall_custom"
  rules = concat(
    [for set in compact([local.static_set]) : {
      ref         = "static_methods"
      description = "Static sites only answer GET and HEAD"
      expression  = "(http.host in {${set}} and not http.request.method in {\"GET\" \"HEAD\"})"
      action      = "block"
      enabled     = true
    }],
    [{
      ref         = "probe_paths"
      description = "Block scans for files these sites never have"
      expression  = "(http.request.uri.path contains \"/.env\" or http.request.uri.path contains \"/.git\" or http.request.uri.path contains \"/wp-admin\" or http.request.uri.path contains \"/wp-login\" or http.request.uri.path contains \"/xmlrpc.php\" or http.request.uri.path contains \"/phpmyadmin\")"
      action      = "block"
      enabled     = true
    }],
  )
}

# Per-IP rate limit on API paths that send email or write data. The free plan
# allows one rule with a 10-second window.
resource "cloudflare_ruleset" "rate_limit" {
  count       = length(var.rate_limited_paths) > 0 ? 1 : 0
  zone_id     = var.zone_id
  name        = "Website framework: rate limits"
  description = "Slow down floods of form submissions"
  kind        = "zone"
  phase       = "http_ratelimit"
  rules = [{
    ref         = "api_write_paths"
    description = "Limit form posts per IP"
    # The free plan only allows the path in rate limit expressions, so this also
    # covers the same paths on site hosts, where nothing real lives at them.
    expression = "(http.request.uri.path in {${local.path_set}})"
    action     = "block"
    ratelimit = {
      characteristics     = ["cf.colo.id", "ip.src"]
      period              = 10
      requests_per_period = var.rate_limit_requests
      mitigation_timeout  = 10
    }
    enabled = true
  }]
}

# Redirects (for moving an old site) and maintenance mode share Cloudflare's
# single-redirect phase. Rules run in order and the first match wins, so
# maintenance comes first.
locals {
  maint_set = join(" ", [for h in var.maintenance_hostnames : "${local.quote}${h}${local.quote}"])

  maintenance_rules = length(var.maintenance_hostnames) == 0 ? [] : [{
    ref         = "maintenance_mode"
    description = "Maintenance mode"
    expression  = "(http.host in {${local.maint_set}} and not starts_with(http.request.uri.path, \"${var.maintenance_path}\") and not starts_with(http.request.uri.path, \"/_astro/\") and http.request.uri.path ne \"/favicon.svg\")"
    action      = "redirect"
    action_parameters = {
      from_value = {
        status_code           = 302
        preserve_query_string = false
        target_url            = { expression = "concat(\"https://\", http.host, \"${var.maintenance_path}\")" }
      }
    }
    enabled = true
  }]

  redirect_rules = [for i, r in var.redirects : {
    ref         = "redirect_${i}"
    description = "Redirect ${r.from}"
    expression = endswith(r.from, "*") ? (
      "(http.host in {${local.site_set}} and http.request.uri.path wildcard \"${r.from}\")"
      ) : (
      "(http.host in {${local.site_set}} and http.request.uri.path eq \"${r.from}\")"
    )
    action = "redirect"
    action_parameters = {
      from_value = {
        status_code           = r.status
        preserve_query_string = true
        target_url = startswith(r.to, "http") ? (
          endswith(r.from, "*") ? { expression = "wildcard_replace(http.request.uri.path, \"${r.from}\", \"${r.to}\")" } : { value = r.to }
          ) : (
          endswith(r.from, "*") ? { expression = "concat(\"https://\", http.host, wildcard_replace(http.request.uri.path, \"${r.from}\", \"${r.to}\"))" } : { expression = "concat(\"https://\", http.host, \"${r.to}\")" }
        )
      }
    }
    enabled = true
  }]
}

resource "cloudflare_ruleset" "redirects" {
  count       = length(local.maintenance_rules) + length(local.redirect_rules) > 0 ? 1 : 0
  zone_id     = var.zone_id
  name        = "Website framework: redirects"
  description = "Maintenance mode and redirects from redirects.json"
  kind        = "zone"
  phase       = "http_request_dynamic_redirect"
  rules       = concat(local.maintenance_rules, local.redirect_rules)
}

# ---- Server-rendered sites ----

# Pages go to the hostname's DNS target, API Gateway. Cloud Connector sends asset
# paths to the site's S3 bucket instead (the free plan allows 10 of these rules).
resource "cloudflare_cloud_connector_rules" "assets" {
  count   = length(var.server_sites) > 0 ? 1 : 0
  zone_id = var.zone_id
  rules = [for host, site in var.server_sites : {
    description                    = "Assets for ${host}"
    enabled                        = true
    expression                     = "(http.host eq \"${host}\" and (${local.asset_expression}))"
    cloud_connector_rules_provider = "aws_s3"
    parameters                     = { host = site.asset_host }
  }]

  lifecycle {
    precondition {
      condition     = length(local.asset_expression) < 3900
      error_message = "web/public has too many files at its top level for one Cloudflare rule. Move some into a folder."
    }
  }
}

# The header is only for the server. Requests for assets go to S3 over HTTP, so
# they must not carry the secret.
resource "cloudflare_ruleset" "origin_secret" {
  count       = length(var.server_sites) > 0 ? 1 : 0
  zone_id     = var.zone_id
  name        = "Website framework: origin secret"
  description = "Proves to the server that a request came through Cloudflare"
  kind        = "zone"
  phase       = "http_request_late_transform"
  rules = [for host, site in var.server_sites : {
    ref         = "origin_secret_${replace(host, "/[^a-zA-Z0-9]/", "_")}"
    description = "Origin secret for ${host}"
    expression  = "(http.host eq \"${host}\" and not (${local.asset_expression}))"
    action      = "rewrite"
    action_parameters = {
      headers = { "X-Origin-Secret" = { operation = "set", value = var.origin_secrets[host] } }
    }
    enabled = true
  }]
}

output "content_security_policy" {
  value = var.content_security_policy
}
