# A proxied (orange cloud) Cloudflare record pointing a hostname at an origin.
# Cloudflare flattens CNAMEs at the zone apex, so this works for example.com too.

variable "zone_id" {
  type = string
}

variable "hostname" {
  type = string
}

variable "target" {
  description = "Origin hostname, e.g. the S3 website endpoint."
  type        = string
}

variable "comment" {
  type    = string
  default = "Managed by Terraform (website framework)"
}

resource "cloudflare_dns_record" "this" {
  zone_id = var.zone_id
  name    = var.hostname
  type    = "CNAME"
  content = var.target
  proxied = true
  ttl     = 1
  comment = var.comment
}

output "hostname" {
  value = var.hostname
}
