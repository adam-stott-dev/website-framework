# Puts a server-rendered site's function on the site's own hostname: an API
# Gateway HTTP API with one catch-all route, reached through Cloudflare. Billed
# per request with no fixed fee. The stage's throttle caps how fast a crawler
# that gets past Cloudflare's cache can run up a bill.

variable "name" {
  type = string
}

variable "hostname" {
  description = "The site's hostname, e.g. example.com. API Gateway passes it on, so the site sees its real address."
  type        = string
}

variable "zone_id" {
  description = "Cloudflare zone for the certificate's validation records."
  type        = string
}

variable "function_name" {
  type = string
}

variable "alias_name" {
  type = string
}

variable "alias_invoke_arn" {
  type = string
}

variable "throttle_rate_limit" {
  description = "Steady-state requests per second allowed to reach the function. Above it, API Gateway answers 429."
  type        = number
}

variable "throttle_burst_limit" {
  type = number
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "tags" {
  type    = map(string)
  default = {}
}

resource "aws_apigatewayv2_api" "site" {
  name                         = var.name
  protocol_type                = "HTTP"
  disable_execute_api_endpoint = true
  tags                         = var.tags
}

resource "aws_apigatewayv2_integration" "fn" {
  api_id                 = aws_apigatewayv2_api.site.id
  integration_type       = "AWS_PROXY"
  integration_uri        = var.alias_invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.site.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.fn.id}"
}

resource "aws_cloudwatch_log_group" "access" {
  name              = "/aws/apigateway/${var.name}"
  retention_in_days = var.log_retention_days
  tags              = var.tags
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.site.id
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
  function_name = var.function_name
  qualifier     = var.alias_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.site.execution_arn}/*/*"
}

# ---- The site's hostname: free ACM certificate, validated through Cloudflare DNS ----

resource "aws_acm_certificate" "site" {
  domain_name       = var.hostname
  validation_method = "DNS"
  tags              = var.tags

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  # The certificate has one name, so one validation record.
  validation = tolist(aws_acm_certificate.site.domain_validation_options)[0]
}

resource "cloudflare_dns_record" "validation" {
  zone_id = var.zone_id
  name    = trimsuffix(local.validation.resource_record_name, ".")
  type    = local.validation.resource_record_type
  content = trimsuffix(local.validation.resource_record_value, ".")
  proxied = false
  ttl     = 300
  comment = "ACM validation for ${var.hostname}"
}

resource "aws_acm_certificate_validation" "site" {
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [cloudflare_dns_record.validation.name]
}

resource "aws_apigatewayv2_domain_name" "site" {
  domain_name = var.hostname

  domain_name_configuration {
    certificate_arn = aws_acm_certificate_validation.site.certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }

  tags = var.tags
}

resource "aws_apigatewayv2_api_mapping" "site" {
  api_id      = aws_apigatewayv2_api.site.id
  domain_name = aws_apigatewayv2_domain_name.site.id
  stage       = aws_apigatewayv2_stage.default.id
}

output "api_id" {
  value = aws_apigatewayv2_api.site.id
}

output "target_domain_name" {
  description = "The hostname Cloudflare's proxied record points at."
  value       = aws_apigatewayv2_domain_name.site.domain_name_configuration[0].target_domain_name
}
