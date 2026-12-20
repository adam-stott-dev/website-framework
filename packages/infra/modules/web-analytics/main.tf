# Cloudflare Web Analytics: free, cookieless page analytics. Returns the token
# the site's <Analytics provider="cloudflare"> beacon needs.

variable "account_id" {
  type = string
}

variable "zone_id" {
  description = "The site's (proxied) Cloudflare zone."
  type        = string
}

# auto_install stays off: the site adds the beacon itself, and only on
# production pages, so dev, staging and previews aren't counted.
resource "cloudflare_web_analytics_site" "this" {
  account_id   = var.account_id
  zone_tag     = var.zone_id
  auto_install = false
}

output "site_token" {
  value = cloudflare_web_analytics_site.this.site_token
}
