# The site's backend: one Lambda function behind an API Gateway HTTP API on a
# custom domain proxied by Cloudflare. Everything here is billed per request
# (HTTP APIs are about a third of the price of REST APIs) with no fixed fee.
# Throttling on the stage caps how fast a flood of requests can run up a bill.

variable "name" {
  description = "Function and API name, e.g. mysite-prod-api."
  type        = string
}

variable "source_dir" {
  description = "Directory holding the bundled handler (index.mjs)."
  type        = string
}

variable "handler" {
  type    = string
  default = "index.handler"
}

variable "runtime" {
  type    = string
  default = "nodejs24.x"
}

variable "memory_mb" {
  description = "More memory also means more CPU. 256 MB suits most JSON APIs."
  type        = number
  default     = 256
}

variable "timeout_seconds" {
  type    = number
  default = 10
}

variable "environment_variables" {
  type    = map(string)
  default = {}
}

variable "extra_policy_json" {
  description = "Extra IAM permissions for the function (SES, SSM, DynamoDB...)."
  type        = string
  default     = null
}

variable "cors_allow_origins" {
  type = list(string)
}

variable "throttle_rate_limit" {
  description = "Steady-state requests per second allowed across the API."
  type        = number
  default     = 50
}

variable "throttle_burst_limit" {
  type    = number
  default = 100
}

variable "reserved_concurrency" {
  description = "Most copies of the function that may run at once. -1 means no limit."
  type        = number
  default     = -1
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "custom_domain" {
  description = "Hostname for the API (e.g. api.example.com), served through Cloudflare. Null keeps the execute-api URL."
  type        = string
  default     = null
}

variable "zone_id" {
  description = "Cloudflare zone for the custom domain's records."
  type        = string
  default     = null
}

variable "tags" {
  type    = map(string)
  default = {}
}

data "archive_file" "bundle" {
  type        = "zip"
  source_dir  = var.source_dir
  output_path = "${path.root}/.terraform/build/${var.name}.zip"
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "fn" {
  name               = "${var.name}-fn"
  assume_role_policy = data.aws_iam_policy_document.assume.json
  tags               = var.tags
}

resource "aws_cloudwatch_log_group" "fn" {
  name              = "/aws/lambda/${var.name}"
  retention_in_days = var.log_retention_days
  tags              = var.tags
}

data "aws_iam_policy_document" "logs" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.fn.arn}:*"]
  }
}

resource "aws_iam_role_policy" "logs" {
  name   = "logs"
  role   = aws_iam_role.fn.id
  policy = data.aws_iam_policy_document.logs.json
}

resource "aws_iam_role_policy" "extra" {
  count  = var.extra_policy_json == null ? 0 : 1
  name   = "app"
  role   = aws_iam_role.fn.id
  policy = var.extra_policy_json
}

resource "aws_lambda_function" "fn" {
  function_name    = var.name
  role             = aws_iam_role.fn.arn
  handler          = var.handler
  runtime          = var.runtime
  architectures    = ["arm64"] # Graviton: about 20% cheaper per GB-second than x86.
  memory_size      = var.memory_mb
  timeout          = var.timeout_seconds
  filename         = data.archive_file.bundle.output_path
  source_code_hash = data.archive_file.bundle.output_base64sha256

  reserved_concurrent_executions = var.reserved_concurrency

  environment {
    variables = merge({ NODE_OPTIONS = "--enable-source-maps" }, var.environment_variables)
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.fn.name
  }

  tags       = var.tags
  depends_on = [aws_iam_role_policy.logs]
}

resource "aws_apigatewayv2_api" "api" {
  name          = var.name
  protocol_type = "HTTP"
  # With a custom domain, only Cloudflare's hostname reaches the API.
  disable_execute_api_endpoint = var.custom_domain != null

  cors_configuration {
    allow_origins = var.cors_allow_origins
    allow_methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
    allow_headers = ["content-type", "authorization"]
    max_age       = 3600
  }

  tags = var.tags
}

resource "aws_apigatewayv2_integration" "fn" {
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.fn.invoke_arn
  payload_format_version = "2.0"
}

# One catch-all route: the function's router matches paths against the shared contract.
resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.fn.id}"
}

resource "aws_cloudwatch_log_group" "access" {
  name              = "/aws/apigateway/${var.name}"
  retention_in_days = var.log_retention_days
  tags              = var.tags
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_rate_limit  = var.throttle_rate_limit
    throttling_burst_limit = var.throttle_burst_limit
  }

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.access.arn
    format = jsonencode({
      requestId = "$context.requestId"
      ip        = "$context.identity.sourceIp"
      method    = "$context.httpMethod"
      path      = "$context.path"
      status    = "$context.status"
      latencyMs = "$context.responseLatency"
      error     = "$context.integrationErrorMessage"
    })
  }

  tags = var.tags
}

resource "aws_lambda_permission" "api" {
  statement_id  = "AllowApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*/*"
}

# ---- Custom domain: free ACM certificate, validated through Cloudflare DNS ----

resource "aws_acm_certificate" "api" {
  count             = var.custom_domain == null ? 0 : 1
  domain_name       = var.custom_domain
  validation_method = "DNS"
  tags              = var.tags

  lifecycle {
    create_before_destroy = true
  }
}

resource "cloudflare_dns_record" "validation" {
  for_each = var.custom_domain == null ? {} : {
    for o in aws_acm_certificate.api[0].domain_validation_options : o.domain_name => o
  }
  zone_id = var.zone_id
  name    = trimsuffix(each.value.resource_record_name, ".")
  type    = each.value.resource_record_type
  content = trimsuffix(each.value.resource_record_value, ".")
  proxied = false
  ttl     = 300
  comment = "ACM validation for ${var.custom_domain}"
}

resource "aws_acm_certificate_validation" "api" {
  count                   = var.custom_domain == null ? 0 : 1
  certificate_arn         = aws_acm_certificate.api[0].arn
  validation_record_fqdns = [for r in cloudflare_dns_record.validation : r.name]
}

resource "aws_apigatewayv2_domain_name" "api" {
  count       = var.custom_domain == null ? 0 : 1
  domain_name = var.custom_domain

  domain_name_configuration {
    certificate_arn = aws_acm_certificate_validation.api[0].certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }

  tags = var.tags
}

resource "aws_apigatewayv2_api_mapping" "api" {
  count       = var.custom_domain == null ? 0 : 1
  api_id      = aws_apigatewayv2_api.api.id
  domain_name = aws_apigatewayv2_domain_name.api[0].id
  stage       = aws_apigatewayv2_stage.default.id
}

resource "cloudflare_dns_record" "api" {
  count   = var.custom_domain == null ? 0 : 1
  zone_id = var.zone_id
  name    = var.custom_domain
  type    = "CNAME"
  content = aws_apigatewayv2_domain_name.api[0].domain_name_configuration[0].target_domain_name
  proxied = true
  ttl     = 1
  comment = "Managed by Terraform (website framework)"
}

output "function_name" {
  value = aws_lambda_function.fn.function_name
}

output "function_role_name" {
  value = aws_iam_role.fn.name
}

output "api_id" {
  value = aws_apigatewayv2_api.api.id
}

output "url" {
  description = "Public URL of the API."
  value       = var.custom_domain == null ? aws_apigatewayv2_stage.default.invoke_url : "https://${var.custom_domain}"
}
