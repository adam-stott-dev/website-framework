# Lets the site send email from its own domain through SES ($0.10 per 1,000
# emails, no monthly fee). Creates the domain identity with DKIM, a custom
# MAIL FROM subdomain so SPF aligns, and the DNS records in Cloudflare.
#
# New AWS accounts start in the SES sandbox, where mail can only go to
# verified addresses. The contact form sends to the site owner, so verifying
# the owner's address (recipient_emails) is enough; AWS emails them a link.

variable "domain" {
  type = string
}

variable "zone_id" {
  type = string
}

variable "mail_from_subdomain" {
  type    = string
  default = "mail"
}

variable "recipient_emails" {
  description = "Addresses to verify so the sandbox can deliver to them (the contact form's To address)."
  type        = list(string)
  default     = []
}

variable "create_dmarc_record" {
  description = "Add a monitoring-only DMARC record. Set false if the domain already has one."
  type        = bool
  default     = true
}

variable "tags" {
  type    = map(string)
  default = {}
}

data "aws_region" "current" {}

resource "aws_sesv2_email_identity" "domain" {
  email_identity = var.domain
  tags           = var.tags
}

resource "cloudflare_dns_record" "dkim" {
  count   = 3
  zone_id = var.zone_id
  name    = "${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}._domainkey.${var.domain}"
  type    = "CNAME"
  content = "${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"
  proxied = false
  ttl     = 3600
  comment = "SES DKIM"
}

locals {
  mail_from = "${var.mail_from_subdomain}.${var.domain}"
}

resource "aws_sesv2_email_identity_mail_from_attributes" "domain" {
  email_identity         = aws_sesv2_email_identity.domain.email_identity
  mail_from_domain       = local.mail_from
  behavior_on_mx_failure = "USE_DEFAULT_VALUE"
}

resource "cloudflare_dns_record" "mail_from_mx" {
  zone_id  = var.zone_id
  name     = local.mail_from
  type     = "MX"
  content  = "feedback-smtp.${data.aws_region.current.region}.amazonses.com"
  priority = 10
  proxied  = false
  ttl      = 3600
  comment  = "SES MAIL FROM"
}

resource "cloudflare_dns_record" "mail_from_spf" {
  zone_id = var.zone_id
  name    = local.mail_from
  type    = "TXT"
  content = "\"v=spf1 include:amazonses.com ~all\""
  proxied = false
  ttl     = 3600
  comment = "SES MAIL FROM SPF"
}

resource "cloudflare_dns_record" "dmarc" {
  count   = var.create_dmarc_record ? 1 : 0
  zone_id = var.zone_id
  name    = "_dmarc.${var.domain}"
  type    = "TXT"
  content = "\"v=DMARC1; p=none;\""
  proxied = false
  ttl     = 3600
  comment = "DMARC (monitoring only)"
}

resource "aws_sesv2_email_identity" "recipient" {
  for_each       = toset(var.recipient_emails)
  email_identity = each.value
  tags           = var.tags
}

output "identity_arn" {
  value = aws_sesv2_email_identity.domain.arn
}

output "domain" {
  value = var.domain
}
