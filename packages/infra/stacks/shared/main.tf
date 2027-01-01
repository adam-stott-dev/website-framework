# Resources shared by every environment of a site: the Cloudflare zone's
# settings and rules, the SES sending domain, the Turnstile widget, Cloudflare
# Web Analytics and the AWS budget. Applied before each environment deploy.

variable "config" {
  description = "Decoded site.config.json."
  type        = any
}

variable "redirects" {
  description = "Decoded redirects.json: [{ from, to, status? }]."
  type = list(object({
    from   = string
    to     = string
    status = optional(number, 301)
  }))
  default = []
}

data "cloudflare_zone" "this" {
  filter = {
    name = var.config.domain
  }
}

locals {
  slug     = var.config.slug
  features = try(var.config.features, {})
  tags     = { site = local.slug, managed-by = "terraform" }

  previews_on  = try(local.features.previews.enabled, false)
  preview_host = local.previews_on ? local.features.previews.hostname : null

  site_hosts = concat([for e in values(var.config.environments) : e.siteHostname], local.previews_on ? [local.preview_host] : [])
  api_hosts  = [for e in values(var.config.environments) : e.apiHostname]
  prod_hosts = try([var.config.environments.prod.siteHostname, var.config.environments.prod.apiHostname], [])

  contact_on   = try(local.features.contactForm.enabled, false)
  analytics_cf = try(local.features.analytics.provider, "none") == "cloudflare"
  alarm_email  = try(local.features.monitoring.alarmEmail, "")
  budget_usd   = try(local.features.monitoring.monthlyBudgetUsd, 0)
  uptime_envs  = [for e in try(local.features.monitoring.uptimeIn, ["prod"]) : e if contains(keys(var.config.environments), e)]
  uptime_urls = flatten([for e in local.uptime_envs : [
    "https://${var.config.environments[e].siteHostname}/",
    "https://${var.config.environments[e].apiHostname}/health",
  ]])

  maintenance_hosts = [for e in try(local.features.maintenance.environments, []) : var.config.environments[e].siteHostname if contains(keys(var.config.environments), e)]

  # Content Security Policy for site pages. Built from the features in use;
  # add sources with features.security.cspExtraSources, or replace it all with
  # features.security.contentSecurityPolicy.
  analytics   = try(local.features.analytics.provider, "none")
  umami_host  = try(regex("^https://[^/]+", local.features.analytics.umamiScriptUrl), "https://cloud.umami.is")
  csp_extra   = try(local.features.security.cspExtraSources, {})
  api_origins = [for h in local.api_hosts : "https://${h}"]
  csp_sources = {
    "default-src" = ["'self'"]
    "script-src" = concat(
      ["'self'", "'wasm-unsafe-eval'"], # wasm: Pagefind search
      local.contact_on ? ["https://challenges.cloudflare.com"] : [],
      local.analytics_cf ? ["https://static.cloudflareinsights.com"] : [],
      local.analytics == "umami" ? [local.umami_host] : [],
      try(local.csp_extra.script, []),
    )
    "style-src" = concat(["'self'", "'unsafe-inline'"], try(local.csp_extra.style, []))
    "img-src"   = concat(["'self'", "data:", "https:"], try(local.csp_extra.img, []))
    "font-src"  = concat(["'self'", "data:"], try(local.csp_extra.font, []))
    "connect-src" = concat(
      ["'self'"],
      local.api_origins,
      local.analytics_cf ? ["https://cloudflareinsights.com"] : [],
      local.analytics == "umami" ? [local.umami_host, "https://api-gateway.umami.dev"] : [],
      try(local.features.auth.enabled, false) ? ["https://*.amazoncognito.com"] : [],
      try(local.csp_extra.connect, []),
    )
    "frame-src"       = concat(local.contact_on ? ["https://challenges.cloudflare.com"] : [], try(local.csp_extra.frame, []))
    "frame-ancestors" = ["'self'"]
    "form-action"     = concat(["'self'"], try(local.features.auth.enabled, false) ? ["https://*.amazoncognito.com"] : [])
    "base-uri"        = ["'self'"]
    "object-src"      = ["'none'"]
  }
  csp_custom = try(local.features.security.contentSecurityPolicy, null)
  csp = local.csp_custom != null && local.csp_custom != "off" ? local.csp_custom : join("; ", concat(
    [for k, v in local.csp_sources : "${k} ${join(" ", v)}" if length(v) > 0],
    ["upgrade-insecure-requests"],
  ))
}

module "zone" {
  source                  = "../../modules/cloudflare-zone"
  zone_id                 = data.cloudflare_zone.this.id
  site_hostnames          = local.site_hosts
  api_hostnames           = local.api_hosts
  indexable_hostnames     = local.prod_hosts
  rate_limited_paths      = try(local.features.security.rateLimitedPaths, local.contact_on ? ["/contact"] : [])
  rate_limit_requests     = try(local.features.security.rateLimitPerTenSeconds, 5)
  content_security_policy = try(local.features.security.contentSecurityPolicy, "") == "off" ? null : local.csp
  redirects               = var.redirects
  hostname_redirects      = { for e in values(var.config.environments) : e.siteHostname => e.redirectHostnames if length(try(e.redirectHostnames, [])) > 0 }
  maintenance_hostnames   = local.maintenance_hosts
}

module "email" {
  count            = local.contact_on ? 1 : 0
  source           = "../../modules/ses-domain"
  domain           = var.config.domain
  zone_id          = data.cloudflare_zone.this.id
  recipient_emails = [for e in split(",", local.features.contactForm.toEmail) : trimspace(e)]
  tags             = local.tags
}

module "turnstile" {
  count                 = local.contact_on ? 1 : 0
  source                = "../../modules/turnstile"
  account_id            = var.config.cloudflare.accountId
  name                  = "${var.config.name} forms"
  hostnames             = local.site_hosts
  secret_parameter_name = "/${local.slug}/turnstile-secret"
  tags                  = local.tags
}

module "analytics" {
  count      = local.analytics_cf && contains(keys(var.config.environments), "prod") ? 1 : 0
  source     = "../../modules/web-analytics"
  account_id = var.config.cloudflare.accountId
  zone_id    = data.cloudflare_zone.this.id
}

module "uptime" {
  count       = local.alarm_email != "" && length(local.uptime_urls) > 0 ? 1 : 0
  source      = "../../modules/uptime-check"
  name        = local.slug
  site_name   = var.config.name
  urls        = local.uptime_urls
  alarm_email = local.alarm_email
  tags        = local.tags
}

module "budget" {
  count             = local.budget_usd > 0 && local.alarm_email != "" ? 1 : 0
  source            = "../../modules/budget"
  name              = "${local.slug}-monthly"
  monthly_limit_usd = local.budget_usd
  email             = local.alarm_email
}

output "zone_id" {
  value = data.cloudflare_zone.this.id
}

output "ses_identity_arn" {
  value = local.contact_on ? module.email[0].identity_arn : null
}

output "turnstile_site_key" {
  value = local.contact_on ? module.turnstile[0].site_key : null
}

output "turnstile_secret_parameter_name" {
  value = local.contact_on ? module.turnstile[0].secret_parameter_name : null
}

output "turnstile_secret_parameter_arn" {
  value = local.contact_on ? module.turnstile[0].secret_parameter_arn : null
}

output "cloudflare_analytics_token" {
  value     = length(module.analytics) > 0 ? module.analytics[0].site_token : null
  sensitive = false
}

output "content_security_policy" {
  value = module.zone.content_security_policy
}
