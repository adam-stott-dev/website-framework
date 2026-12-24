# One environment of the site. Applied by the deploy pipeline with
#   terraform init -backend-config=bucket=<stateBucket> -backend-config=key=<slug>/<env>/site.tfstate -backend-config=region=<region>
#   terraform apply -var environment=<env>
# The API must be built first (pnpm build), so api/dist/index.mjs exists.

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

variable "environment" {
  description = "dev, staging or prod."
  type        = string
}

locals {
  config = jsondecode(file("${path.module}/../../site.config.json"))
}

provider "aws" {
  region = local.config.aws.region
  default_tags {
    tags = { site = local.config.slug, environment = var.environment }
  }
}

provider "cloudflare" {}

module "site" {
  source         = "../../node_modules/@adam-stott-dev/site-infra/stacks/site"
  config         = local.config
  environment    = var.environment
  api_source_dir = "${path.module}/../../api/dist"
}

output "bucket_name" {
  value = module.site.bucket_name
}

output "preview_bucket_name" {
  value = module.site.preview_bucket_name
}

output "site_url" {
  value = module.site.site_url
}

output "api_url" {
  value = module.site.api_url
}

output "server_function_name" {
  value = module.site.server_function_name
}

output "server_origin" {
  value = module.site.server_origin
}

output "zone_id" {
  value = module.site.zone_id
}

output "purge_hostnames" {
  value = module.site.purge_hostnames
}

output "build_env" {
  value = module.site.build_env
}
