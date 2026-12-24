mock_provider "aws" {
  mock_data "aws_region" {
    defaults = { region = "eu-west-2" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{}" }
  }
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/mock" }
  }
  mock_resource "aws_acm_certificate" {
    defaults = { arn = "arn:aws:acm:eu-west-2:123456789012:certificate/mock", domain_validation_options = [{ domain_name = "example.com", resource_record_name = "_a.example.com.", resource_record_type = "CNAME", resource_record_value = "_b.acm-validations.aws." }] }
  }
  mock_resource "aws_acm_certificate_validation" {
    defaults = { certificate_arn = "arn:aws:acm:eu-west-2:123456789012:certificate/mock" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:eu-west-2:123456789012:log-group:mock" }
  }
  mock_resource "aws_lambda_alias" {
    defaults = { invoke_arn = "arn:aws:apigateway:eu-west-2:lambda:path/2015-03-31/functions/mock/invocations" }
  }
  mock_resource "aws_lambda_function" {
    defaults = { invoke_arn = "arn:aws:apigateway:eu-west-2:lambda:path/2015-03-31/functions/mock/invocations" }
  }
  mock_resource "aws_apigatewayv2_api" {
    defaults = { execution_arn = "arn:aws:execute-api:eu-west-2:123456789012:mock" }
  }
}
mock_provider "cloudflare" {
  mock_data "cloudflare_ip_ranges" {
    defaults = { ipv4_cidrs = ["192.0.2.0/24"] }
  }
}
mock_provider "archive" {}

# The API module is tested by every static site. Here only whether it exists matters.
override_module {
  target  = module.api
  outputs = { url = "https://api.example.com", function_name = "example-prod-api", api_id = "api" }
}

override_data {
  target = data.terraform_remote_state.shared
  values = {
    outputs = {
      zone_id                  = "0123456789abcdef0123456789abcdef"
      origin_secret_parameters = { prod = { name = "/example/prod/origin-secrets", arn = "arn:aws:ssm:eu-west-2:123456789012:parameter/example/prod/origin-secrets" } }
    }
  }
}

variables {
  environment    = "prod"
  api_source_dir = "."
  config = {
    name         = "Example"
    slug         = "example"
    aws          = { region = "eu-west-2", stateBucket = "example-tfstate" }
    environments = { prod = { siteHostname = "example.com" } }
    features     = { server = { enabled = true, requestsPerSecond = 40, burst = 80 } }
  }
}

run "server_mode" {
  assert {
    condition     = length(module.server) == 1 && length(module.server_api) == 1 && length(module.api) == 0
    error_message = "A server-rendered site has a site function, and no separate API unless it asks for one."
  }
  assert {
    condition     = output.server_function_name == "example-prod-server" && output.api_url == null
    error_message = "The pipeline reads the function's name."
  }
}

run "static_mode" {
  variables {
    config = {
      name         = "Example"
      slug         = "example"
      aws          = { region = "eu-west-2", stateBucket = "example-tfstate" }
      environments = { prod = { siteHostname = "example.com", apiHostname = "api.example.com" } }
      features     = {}
    }
  }

  assert {
    condition     = length(module.server) == 0 && length(module.server_api) == 0 && output.api_url == "https://api.example.com"
    error_message = "A static site has its API and nothing else."
  }
}
