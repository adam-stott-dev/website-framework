# One environment of a site (dev, staging or prod): the S3 bucket and DNS for
# the static site, the Lambda API on its own hostname, and the optional
# features switched on in site.config.json. Dev also hosts pull request previews.

variable "config" {
  description = "Decoded site.config.json."
  type        = any
}

variable "environment" {
  description = "dev, staging or prod: a key of environments in site.config.json."
  type        = string
}

variable "api_source_dir" {
  description = "Directory holding the bundled API (index.mjs). Not needed when the environment has no apiHostname."
  type        = string
  default     = null
}

variable "lambda_runtime" {
  type    = string
  default = "nodejs24.x"
}

locals {
  slug     = var.config.slug
  env      = var.config.environments[var.environment]
  features = try(var.config.features, {})
  name     = "${local.slug}-${var.environment}"
  is_prod  = var.environment == "prod"
  tags     = { site = local.slug, environment = var.environment, managed-by = "terraform" }

  # Previews of server-rendered sites aren't supported yet.
  previews_on  = var.environment == "dev" && try(local.features.previews.enabled, false) && !local.server_on
  preview_host = local.previews_on ? local.features.previews.hostname : null

  contact_on = try(local.features.contactForm.enabled, false)
  auth_on    = try(local.features.auth.enabled, false)
  db_on      = try(local.features.database.enabled, false)
  server_on  = try(local.features.server.enabled, false)
  # A server-rendered site can serve its API from the same app, so the separate API is optional.
  api_on      = try(local.env.apiHostname, null) != null
  alarm_email = try(local.features.monitoring.alarmEmail, "")
  alarms_on   = local.alarm_email != "" && contains(try(local.features.monitoring.alarmsIn, ["prod"]), var.environment)

  site_origins = concat(
    ["https://${local.env.siteHostname}"],
    local.previews_on ? ["https://${local.preview_host}"] : [],
    var.environment == "dev" ? ["http://localhost:4321"] : [],
  )
}

data "terraform_remote_state" "shared" {
  backend = "s3"
  config = {
    bucket = var.config.aws.stateBucket
    key    = "${local.slug}/shared.tfstate"
    region = var.config.aws.region
  }
}

data "cloudflare_ip_ranges" "this" {}

locals {
  shared  = data.terraform_remote_state.shared.outputs
  zone_id = local.shared.zone_id
}

# ---- Site files ----

# The whole site when it's static. For a server-rendered site, its assets: Cloudflare
# sends pages to the server and asset paths here.

module "site" {
  source                = "../../modules/static-site"
  hostname              = local.env.siteHostname
  cloudflare_ipv4_cidrs = data.cloudflare_ip_ranges.this.ipv4_cidrs
  force_destroy         = !local.is_prod
  tags                  = local.tags
}

module "site_dns" {
  source   = "../../modules/site-dns"
  zone_id  = local.zone_id
  hostname = local.env.siteHostname
  target   = local.server_on ? module.server_api[0].target_domain_name : module.site.website_endpoint
}

module "preview" {
  count                 = local.previews_on ? 1 : 0
  source                = "../../modules/static-site"
  hostname              = local.preview_host
  cloudflare_ipv4_cidrs = data.cloudflare_ip_ranges.this.ipv4_cidrs
  versioning            = false
  expire_days           = 30
  force_destroy         = true
  tags                  = local.tags
}

module "preview_dns" {
  count    = local.previews_on ? 1 : 0
  source   = "../../modules/site-dns"
  zone_id  = local.zone_id
  hostname = local.preview_host
  target   = module.preview[0].website_endpoint
}

# ---- Optional: sign-in and data ----

module "auth" {
  count               = local.auth_on ? 1 : 0
  source              = "../../modules/cognito-auth"
  name                = local.name
  domain_prefix       = local.name
  callback_urls       = [for o in local.site_origins : "${o}/auth/callback/"]
  logout_urls         = [for o in local.site_origins : "${o}/"]
  deletion_protection = local.is_prod
  tags                = local.tags
}

module "database" {
  count                  = local.db_on ? 1 : 0
  source                 = "../../modules/dynamodb-table"
  name                   = "${local.name}-data"
  point_in_time_recovery = local.is_prod
  deletion_protection    = local.is_prod
  tags                   = local.tags
}

# ---- API ----

data "aws_iam_policy_document" "api" {
  statement {
    sid       = "Identity"
    actions   = ["sts:GetCallerIdentity"]
    resources = ["*"]
  }

  dynamic "statement" {
    for_each = local.contact_on ? [1] : []
    content {
      sid       = "SendContactEmail"
      actions   = ["ses:SendEmail"]
      resources = ["*"]
      condition {
        test     = "StringEquals"
        variable = "ses:FromAddress"
        values   = [local.features.contactForm.fromEmail]
      }
    }
  }

  dynamic "statement" {
    for_each = local.contact_on ? [1] : []
    content {
      sid       = "ReadTurnstileSecret"
      actions   = ["ssm:GetParameter"]
      resources = [local.shared.turnstile_secret_parameter_arn]
    }
  }

  dynamic "statement" {
    for_each = local.db_on ? [1] : []
    content {
      sid = "Database"
      actions = [
        "dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem",
        "dynamodb:Query", "dynamodb:BatchGetItem", "dynamodb:BatchWriteItem", "dynamodb:ConditionCheckItem",
      ]
      resources = [module.database[0].table_arn, "${module.database[0].table_arn}/index/*"]
    }
  }
}

moved {
  from = module.api
  to   = module.api[0]
}

module "api" {
  count              = local.api_on ? 1 : 0
  source             = "../../modules/lambda-api"
  name               = "${local.name}-api"
  source_dir         = var.api_source_dir
  runtime            = var.lambda_runtime
  custom_domain      = local.env.apiHostname
  zone_id            = local.zone_id
  cors_allow_origins = local.site_origins
  extra_policy_json  = data.aws_iam_policy_document.api.json
  # Production can take more traffic; other environments are capped low to keep costs tiny.
  throttle_rate_limit  = local.is_prod ? 100 : 10
  throttle_burst_limit = local.is_prod ? 200 : 20
  tags                 = local.tags

  environment_variables = merge(
    {
      APP_ENV   = var.environment
      SITE_NAME = var.config.name
    },
    local.contact_on ? {
      CONTACT_TO_EMAIL       = local.features.contactForm.toEmail
      CONTACT_FROM_EMAIL     = local.features.contactForm.fromEmail
      TURNSTILE_SECRET_PARAM = local.shared.turnstile_secret_parameter_name
      TURNSTILE_HOSTNAMES    = join(",", compact([local.env.siteHostname, local.preview_host]))
    } : {},
    local.auth_on ? {
      COGNITO_USER_POOL_ID = module.auth[0].user_pool_id
      COGNITO_CLIENT_ID    = module.auth[0].client_id
    } : {},
    local.db_on ? { TABLE_NAME = module.database[0].table_name } : {},
  )
}

# ---- Server-rendered pages (features.server) ----

module "server" {
  count                = local.server_on ? 1 : 0
  source               = "../../modules/server-function"
  name                 = "${local.name}-server"
  runtime              = var.lambda_runtime
  memory_mb            = coalesce(try(local.features.server.memoryMb, null), 1024)
  timeout_seconds      = coalesce(try(local.features.server.timeoutSeconds, null), 15)
  reserved_concurrency = try(local.features.server.reservedConcurrency, null)
  tags                 = local.tags

  extra_policy_json = data.aws_iam_policy_document.server[0].json

  environment_variables = {
    APP_ENV              = var.environment
    SITE_NAME            = var.config.name
    ORIGIN_SECRETS_PARAM = local.shared.origin_secret_parameters[var.environment].name
  }
}

data "aws_iam_policy_document" "server" {
  count = local.server_on ? 1 : 0

  statement {
    sid       = "ReadOriginSecrets"
    actions   = ["ssm:GetParameter"]
    resources = [local.shared.origin_secret_parameters[var.environment].arn]
  }
}

module "server_api" {
  count            = local.server_on ? 1 : 0
  source           = "../../modules/server-api"
  name             = "${local.name}-server"
  hostname         = local.env.siteHostname
  zone_id          = local.zone_id
  function_name    = module.server[0].function_name
  alias_name       = module.server[0].alias_name
  alias_invoke_arn = module.server[0].alias_invoke_arn
  # Production uses the site's own limits. Other environments are capped low to keep costs tiny.
  throttle_rate_limit  = min(coalesce(try(local.features.server.requestsPerSecond, null), 25), local.is_prod ? 10000 : 10)
  throttle_burst_limit = min(coalesce(try(local.features.server.burst, null), 50), local.is_prod ? 5000 : 20)
  tags                 = local.tags
}

module "monitoring" {
  count         = local.alarms_on && local.api_on ? 1 : 0
  source        = "../../modules/monitoring"
  name          = local.name
  alarm_email   = local.alarm_email
  function_name = module.api[0].function_name
  api_id        = module.api[0].api_id
  tags          = local.tags
}

# ---- Outputs read by the deploy pipeline ----

output "bucket_name" {
  value = module.site.bucket_name
}

output "preview_bucket_name" {
  value = local.previews_on ? module.preview[0].bucket_name : null
}

output "site_url" {
  value = "https://${local.env.siteHostname}"
}

output "api_url" {
  description = "Null when the environment has no apiHostname."
  value       = local.api_on ? module.api[0].url : null
}

output "server_function_name" {
  description = "The function the pipeline deploys a server-rendered site to. Null for static sites."
  value       = local.server_on ? module.server[0].function_name : null
}

output "server_origin" {
  description = "The API Gateway hostname behind Cloudflare. The pipeline checks it refuses direct requests."
  value       = local.server_on ? module.server_api[0].target_domain_name : null
}

output "zone_id" {
  value = local.zone_id
}

output "purge_hostnames" {
  description = "Hostnames to purge from Cloudflare's cache after a deploy."
  value       = [local.env.siteHostname]
}

# Public values baked into the site build as PUBLIC_* variables.
output "build_env" {
  value = merge(
    local.api_on ? { PUBLIC_API_URL = module.api[0].url } : {},
    local.contact_on && local.shared.turnstile_site_key != null ? { PUBLIC_TURNSTILE_SITE_KEY = local.shared.turnstile_site_key } : {},
    local.is_prod && try(local.shared.cloudflare_analytics_token, null) != null ? { PUBLIC_CF_ANALYTICS_TOKEN = local.shared.cloudflare_analytics_token } : {},
    local.auth_on ? {
      PUBLIC_COGNITO_CLIENT_ID = module.auth[0].client_id
      PUBLIC_COGNITO_DOMAIN    = module.auth[0].hosted_ui_url
    } : {},
  )
}
