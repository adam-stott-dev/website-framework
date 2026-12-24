# Runs a server-rendered Astro site: a Node server in one arm64 Lambda function.
# The Lambda Web Adapter layer turns each invocation into a plain HTTP request to
# the server, so the site needs no Lambda-specific code. Billed per request and
# per GB-second, with no fixed fee.
#
# Terraform creates the function with a placeholder, because the site is built
# after Terraform has run (the build needs its outputs). The deploy pipeline
# uploads the real code, and Terraform leaves that alone afterwards.
#
# Visitors reach the "live" alias, which points at one published version. A deploy
# publishes a new version and then moves the alias, and a rollback moves it back.

variable "name" {
  description = "Function name, e.g. mysite-prod-server."
  type        = string
}

variable "runtime" {
  type    = string
  default = "nodejs24.x"
}

variable "memory_mb" {
  description = "More memory also means more CPU. 1024 MB suits rendering pages."
  type        = number
  default     = 1024
}

variable "timeout_seconds" {
  description = "API Gateway gives up after 30 seconds, so a longer timeout only costs money."
  type        = number
  default     = 15

  validation {
    condition     = var.timeout_seconds >= 1 && var.timeout_seconds <= 30
    error_message = "timeout_seconds must be between 1 and 30."
  }
}

variable "reserved_concurrency" {
  description = "Most copies of the function that may run at once. Null means no limit of its own. AWS keeps 100 of the account's concurrency unreserved, so small accounts can't set this."
  type        = number
  default     = null
}

variable "web_adapter_layer_version" {
  description = "Version of AWS's LambdaAdapterLayerArm64 layer: https://github.com/aws/aws-lambda-web-adapter/releases"
  type        = number
  default     = 30
}

variable "environment_variables" {
  type    = map(string)
  default = {}
}

variable "extra_policy_json" {
  description = "Extra IAM permissions for the function."
  type        = string
  default     = null
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "tags" {
  type    = map(string)
  default = {}
}

data "aws_region" "current" {}

locals {
  port = "8080"
}

data "archive_file" "placeholder" {
  type             = "zip"
  output_path      = "${path.root}/.terraform/build/${var.name}-placeholder.zip"
  output_file_mode = "0755"

  source {
    filename = "run.sh"
    content  = <<-EOT
      #!/bin/bash
      exec node -e 'require("node:http").createServer((_, res) => res.writeHead(503).end("Not deployed yet")).listen(process.env.PORT)'
    EOT
  }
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
  handler          = "run.sh"
  runtime          = var.runtime
  architectures    = ["arm64"] # Graviton: about 20% cheaper per GB-second than x86.
  memory_size      = var.memory_mb
  timeout          = var.timeout_seconds
  filename         = data.archive_file.placeholder.output_path
  source_code_hash = data.archive_file.placeholder.output_base64sha256
  publish          = true
  layers           = ["arn:aws:lambda:${data.aws_region.current.region}:753240598075:layer:LambdaAdapterLayerArm64:${var.web_adapter_layer_version}"]

  reserved_concurrent_executions = coalesce(var.reserved_concurrency, -1)

  environment {
    variables = merge(var.environment_variables, {
      AWS_LAMBDA_EXEC_WRAPPER = "/opt/bootstrap"
      PORT                    = local.port
      AWS_LWA_PORT            = local.port
      # Ready means the port is open. An HTTP check would render the home page on every cold start.
      AWS_LWA_READINESS_CHECK_PROTOCOL = "tcp"
    })
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.fn.name
  }

  lifecycle {
    ignore_changes = [filename, source_code_hash]
  }

  tags       = var.tags
  depends_on = [aws_iam_role_policy.logs]
}

resource "aws_lambda_alias" "live" {
  name             = "live"
  description      = "The version visitors get. Moved by the deploy pipeline."
  function_name    = aws_lambda_function.fn.function_name
  function_version = aws_lambda_function.fn.version

  lifecycle {
    ignore_changes = [function_version]
  }
}

output "function_name" {
  value = aws_lambda_function.fn.function_name
}

output "function_arn" {
  value = aws_lambda_function.fn.arn
}

output "alias_name" {
  value = aws_lambda_alias.live.name
}

output "alias_invoke_arn" {
  value = aws_lambda_alias.live.invoke_arn
}

output "function_role_name" {
  value = aws_iam_role.fn.name
}
