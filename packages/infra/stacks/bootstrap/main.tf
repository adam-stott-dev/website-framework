# One-off setup for a site's AWS account, run by hand with admin credentials:
#   - the S3 bucket for Terraform state
#   - GitHub OIDC deploy roles, one per environment
# Everything after this is deployed by GitHub Actions.

variable "config" {
  description = "Decoded site.config.json."
  type        = any
}

variable "create_oidc_provider" {
  description = "Set false when the AWS account already has the GitHub OIDC provider (one per account)."
  type        = bool
  default     = true
}

data "aws_caller_identity" "current" {}

locals {
  slug         = var.config.slug
  environments = keys(var.config.environments)
  tags         = { site = local.slug, managed-by = "terraform" }
  account      = data.aws_caller_identity.current.account_id
  region       = var.config.aws.region
  previews     = try(var.config.features.previews, null)
  hostnames = concat(
    [for e in values(var.config.environments) : e.siteHostname],
    try(local.previews.enabled, false) ? [local.previews.hostname] : [],
  )
}

module "state" {
  source      = "../../modules/state-backend"
  bucket_name = var.config.aws.stateBucket
  tags        = local.tags
}

# What the pipeline needs to run Terraform and deploy. Scoped to this site's
# resource names where AWS allows it.
data "aws_iam_policy_document" "deploy" {
  statement {
    sid     = "TerraformState"
    actions = ["s3:ListBucket", "s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = [
      module.state.bucket_arn,
      "${module.state.bucket_arn}/${local.slug}/*",
    ]
  }

  statement {
    sid       = "SiteBuckets"
    actions   = ["s3:*"]
    resources = flatten([for h in local.hostnames : ["arn:aws:s3:::${h}", "arn:aws:s3:::${h}/*"]])
  }

  statement {
    sid     = "ApiAndFunctions"
    actions = ["lambda:*", "apigateway:*", "acm:*", "logs:*", "cloudwatch:*", "sns:*", "ses:*", "budgets:*", "cognito-idp:*", "events:*"]
    # API Gateway, ACM, budgets and SES identities can't be scoped by name before they exist.
    resources = ["*"]
  }

  statement {
    sid       = "Data"
    actions   = ["dynamodb:*"]
    resources = ["arn:aws:dynamodb:${local.region}:${local.account}:table/${local.slug}-*"]
  }

  statement {
    sid       = "Secrets"
    actions   = ["ssm:*"]
    resources = ["arn:aws:ssm:${local.region}:${local.account}:parameter/${local.slug}/*"]
  }

  statement {
    sid       = "SsmDescribe"
    actions   = ["ssm:DescribeParameters"]
    resources = ["*"]
  }

  statement {
    sid       = "FunctionRoles"
    actions   = ["iam:*Role", "iam:*RolePolicy", "iam:*RolePolicies", "iam:ListAttachedRolePolicies", "iam:ListInstanceProfilesForRole", "iam:TagRole", "iam:UntagRole", "iam:PassRole"]
    resources = ["arn:aws:iam::${local.account}:role/${local.slug}-*"]
  }

  statement {
    sid       = "ServiceLinkedRoles"
    actions   = ["iam:CreateServiceLinkedRole"]
    resources = ["arn:aws:iam::${local.account}:role/aws-service-role/*"]
  }
}

module "github" {
  source               = "../../modules/github-oidc"
  repository           = var.config.github.repository
  environments         = local.environments
  name_prefix          = local.slug
  create_oidc_provider = var.create_oidc_provider
  policy_json          = data.aws_iam_policy_document.deploy.json
  tags                 = local.tags
}

output "state_bucket" {
  value = module.state.bucket_name
}

output "deploy_role_arns" {
  description = "Save each as the AWS_ROLE_ARN variable of the matching GitHub Environment."
  value       = module.github.role_arns
}
