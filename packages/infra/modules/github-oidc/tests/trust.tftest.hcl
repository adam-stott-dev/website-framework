# Trust policies are rendered locally, so the fake credentials are never used.
provider "aws" {
  region                      = "eu-west-2"
  access_key                  = "test"
  secret_key                  = "test"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
}

variables {
  repository   = "octo-org/octo-repo"
  environments = ["dev", "prod"]
  name_prefix  = "octo"
  policy_json  = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
}

# The provider's ARN is unknown until apply, which would hide the policy.
override_resource {
  target          = aws_iam_openid_connect_provider.github
  override_during = plan
  values = {
    arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
  }
}

run "accepts_both_subject_formats" {
  command = plan

  assert {
    condition = toset(jsondecode(aws_iam_role.deploy["prod"].assume_role_policy).Statement[0].Condition.StringLike["token.actions.githubusercontent.com:sub"]) == toset([
      "repo:octo-org/octo-repo:environment:prod",
      "repo:octo-org@*/octo-repo@*:environment:prod",
    ])
    error_message = "The role must accept GitHub's subject with and without numeric ids."
  }
}

run "pins_repository_and_environment" {
  command = plan

  assert {
    condition = alltrue([
      for env in ["dev", "prod"] : jsondecode(aws_iam_role.deploy[env].assume_role_policy).Statement[0].Condition.StringEquals == {
        "token.actions.githubusercontent.com:aud"         = "sts.amazonaws.com"
        "token.actions.githubusercontent.com:repository"  = "octo-org/octo-repo"
        "token.actions.githubusercontent.com:environment" = env
      }
    ])
    error_message = "Each role must match its repository and environment exactly."
  }
}
