# Lets GitHub Actions deploy without stored AWS keys. Each environment gets its
# own role, which only a workflow job running in the matching GitHub
# Environment (dev, staging, prod) of this repository can assume.

variable "repository" {
  description = "owner/repo allowed to assume the roles."
  type        = string
}

variable "environments" {
  description = "GitHub Environment names, one role each."
  type        = list(string)
}

variable "name_prefix" {
  description = "Prefix for role names, usually the site slug."
  type        = string
}

variable "create_oidc_provider" {
  description = "An AWS account has one GitHub OIDC provider. Set false if another stack already created it."
  type        = bool
  default     = true
}

variable "policy_json" {
  description = "Permissions policy attached to every deploy role."
  type        = string
}

variable "tags" {
  type    = map(string)
  default = {}
}

locals {
  provider_url = "token.actions.githubusercontent.com"
}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_oidc_provider ? 1 : 0
  url            = "https://${local.provider_url}"
  client_id_list = ["sts.amazonaws.com"]
  tags           = var.tags
}

data "aws_iam_openid_connect_provider" "github" {
  count = var.create_oidc_provider ? 0 : 1
  url   = "https://${local.provider_url}"
}

locals {
  provider_arn = var.create_oidc_provider ? aws_iam_openid_connect_provider.github[0].arn : data.aws_iam_openid_connect_provider.github[0].arn
}

data "aws_iam_policy_document" "trust" {
  for_each = toset(var.environments)

  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.provider_url}:aud"
      values   = ["sts.amazonaws.com"]
    }
    # Repositories created, renamed or transferred after 15 July 2026 have
    # numeric ids in their subject. The ids aren't known here, so they are
    # wildcards; the exact repository and environment checks below keep every
    # other repository out.
    condition {
      test     = "StringLike"
      variable = "${local.provider_url}:sub"
      values = [
        "repo:${var.repository}:environment:${each.key}",
        "repo:${replace(var.repository, "/", "@*/")}@*:environment:${each.key}",
      ]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.provider_url}:repository"
      values   = [var.repository]
    }
    condition {
      test     = "StringEquals"
      variable = "${local.provider_url}:environment"
      values   = [each.key]
    }
  }
}

resource "aws_iam_role" "deploy" {
  for_each             = toset(var.environments)
  name                 = "${var.name_prefix}-github-deploy-${each.key}"
  assume_role_policy   = data.aws_iam_policy_document.trust[each.key].json
  max_session_duration = 3600
  tags                 = var.tags
}

resource "aws_iam_role_policy" "deploy" {
  for_each = toset(var.environments)
  name     = "deploy"
  role     = aws_iam_role.deploy[each.key].id
  policy   = var.policy_json
}

output "role_arns" {
  description = "Deploy role ARN per environment. Save each as the AWS_ROLE_ARN variable of the matching GitHub Environment."
  value       = { for env, role in aws_iam_role.deploy : env => role.arn }
}
