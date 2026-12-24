mock_provider "aws" {}
mock_provider "cloudflare" {
  mock_data "cloudflare_zone" {
    defaults = { id = "0123456789abcdef0123456789abcdef" }
  }
}
mock_provider "archive" {}

variables {
  config = {
    name       = "Example"
    slug       = "example"
    domain     = "example.com"
    aws        = { region = "eu-west-1", stateBucket = "example-tfstate" }
    cloudflare = { accountId = "00000000000000000000000000000000" }
    environments = {
      dev  = { siteHostname = "dev.example.com" }
      prod = { siteHostname = "example.com" }
    }
    features = { server = { enabled = true } }
  }
  public_files = ["favicon.svg", "images/a.png", "images/b/c.png", "my file.txt"]
}

run "server_mode" {
  assert {
    condition     = join(" ", local.public_paths) == "/favicon.svg /images/ /my%20file.txt"
    error_message = "Folders are matched whole and names are URL-encoded."
  }
  assert {
    condition     = local.website_endpoint == "s3-website-eu-west-1.amazonaws.com"
    error_message = "eu-west-1's website endpoint uses a dash."
  }
  assert {
    condition     = keys(output.origin_secret_parameters) == ["dev", "prod"]
    error_message = "Each environment has its own secrets."
  }
  assert {
    condition     = length(split(",", nonsensitive(aws_ssm_parameter.origin_secrets["prod"].value))) == 2
    error_message = "The server accepts two secrets, so one can be replaced at a time."
  }
}

run "static_mode" {
  variables {
    config = {
      name       = "Example"
      slug       = "example"
      domain     = "example.com"
      aws        = { region = "eu-west-2", stateBucket = "example-tfstate" }
      cloudflare = { accountId = "00000000000000000000000000000000" }
      environments = {
        prod = { siteHostname = "example.com", apiHostname = "api.example.com" }
      }
      features = {}
    }
  }

  assert {
    condition     = length(random_password.origin) == 0 && length(aws_ssm_parameter.origin_secrets) == 0
    error_message = "Static sites create no origin secrets."
  }
}
