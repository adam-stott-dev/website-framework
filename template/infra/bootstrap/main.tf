# Run once by hand with admin AWS credentials (see the README):
#   cd infra/bootstrap && terraform init && terraform apply
# Creates the Terraform state bucket and the GitHub deploy roles.
# State starts local; move it into the new bucket afterwards with the
# backend block below and `terraform init -migrate-state`.

terraform {
  required_version = ">= 1.10.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # backend "s3" {
  #   bucket       = "example-site-tfstate"
  #   key          = "example-site/bootstrap.tfstate"
  #   region       = "eu-west-2"
  #   use_lockfile = true
  # }
}

locals {
  config = jsondecode(file("${path.module}/../../site.config.json"))
}

provider "aws" {
  region = local.config.aws.region
  default_tags {
    tags = { site = local.config.slug }
  }
}

variable "create_oidc_provider" {
  description = "Set false if this AWS account already has the GitHub OIDC provider."
  type        = bool
  default     = true
}

module "bootstrap" {
  source               = "../../node_modules/@adam-stott-dev/site-infra/stacks/bootstrap"
  config               = local.config
  create_oidc_provider = var.create_oidc_provider
}

output "state_bucket" {
  value = module.bootstrap.state_bucket
}

output "deploy_role_arns" {
  value = module.bootstrap.deploy_role_arns
}
