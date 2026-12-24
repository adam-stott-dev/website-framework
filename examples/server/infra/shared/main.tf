# Zone-wide Cloudflare rules, the SES domain, Turnstile, analytics and the
# budget, shared by every environment. Applied by the deploy pipeline:
#   terraform init -backend-config=bucket=<stateBucket> -backend-config=key=<slug>/shared.tfstate -backend-config=region=<region>

terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.10"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.4"
    }
  }
  backend "s3" {
    use_lockfile = true
  }
}

locals {
  config = jsondecode(file("${path.module}/../../site.config.json"))
  # Redirects for moved pages, applied by Cloudflare. See redirects.json.
  redirects = try(jsondecode(file("${path.module}/../../redirects.json")).redirects, [])
}

provider "aws" {
  region = local.config.aws.region
  default_tags {
    tags = { site = local.config.slug }
  }
}

# Reads CLOUDFLARE_API_TOKEN from the environment.
provider "cloudflare" {}

module "shared" {
  source    = "../../node_modules/@adam-stott-dev/site-infra/stacks/shared"
  config    = local.config
  redirects = local.redirects
  # On server-rendered sites, Cloudflare fetches these from S3 instead of the server.
  public_files = fileset("${path.module}/../../web/public", "**")
}

output "zone_id" {
  value = module.shared.zone_id
}

output "origin_secret_parameters" {
  value = module.shared.origin_secret_parameters
}

output "ses_identity_arn" {
  value = module.shared.ses_identity_arn
}

output "turnstile_site_key" {
  value = module.shared.turnstile_site_key
}

output "turnstile_secret_parameter_name" {
  value = module.shared.turnstile_secret_parameter_name
}

output "turnstile_secret_parameter_arn" {
  value = module.shared.turnstile_secret_parameter_arn
}

output "cloudflare_analytics_token" {
  value = module.shared.cloudflare_analytics_token
}

output "content_security_policy" {
  value = module.shared.content_security_policy
}
