# A Cloudflare Turnstile widget (free) for the site's forms. The site key is
# public and goes into the build; the secret is stored in SSM Parameter Store
# as a SecureString, where the API reads it.

variable "account_id" {
  type = string
}

variable "name" {
  type = string
}

variable "hostnames" {
  description = "Hostnames the widget may run on (every environment and previews)."
  type        = list(string)
}

variable "secret_parameter_name" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "cloudflare_turnstile_widget" "this" {
  account_id = var.account_id
  name       = var.name
  domains    = var.hostnames
  mode       = "managed"
  region     = "world"
}

resource "aws_ssm_parameter" "secret" {
  name        = var.secret_parameter_name
  description = "Turnstile secret for ${var.name}"
  type        = "SecureString"
  value       = cloudflare_turnstile_widget.this.secret
  tags        = var.tags
}

output "site_key" {
  value = cloudflare_turnstile_widget.this.sitekey
}

output "secret_parameter_name" {
  value = aws_ssm_parameter.secret.name
}

output "secret_parameter_arn" {
  value = aws_ssm_parameter.secret.arn
}
