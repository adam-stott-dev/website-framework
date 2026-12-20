# Resources shared by every environment of a site: the Cloudflare zone's
# settings and rules, the SES sending domain, the Turnstile widget, Cloudflare
# Web Analytics and the AWS budget. Applied before each environment deploy.

variable "config" {
  description = "Decoded site.config.json."
  type        = any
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
}

module "zone" {
  source              = "../../modules/cloudflare-zone"
  zone_id             = data.cloudflare_zone.this.id
  site_hostnames      = local.site_hosts
  api_hostnames       = local.api_hosts
  indexable_hostnames = local.prod_hosts
  rate_limited_paths  = local.contact_on ? ["/contact"] : []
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
