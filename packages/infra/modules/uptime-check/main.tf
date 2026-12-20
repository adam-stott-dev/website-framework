# A scheduled Lambda that checks the site and API respond, and emails when
# one goes down or comes back. Every five minutes is about 9,000 short runs a
# month, which sits inside Lambda's free tier; the EventBridge schedule, the
# SSM parameter holding the last state and SNS email are free at this volume.
# Checks run from one AWS region, so they catch outages, not regional blips.

variable "name" {
  type = string
}

variable "site_name" {
  type = string
}

variable "urls" {
  description = "URLs to check, e.g. the home page and the API's /health."
  type        = list(string)
}

variable "alarm_email" {
  type = string
}

variable "schedule" {
  type    = string
  default = "rate(5 minutes)"
}

variable "tags" {
  type    = map(string)
  default = {}
}

data "archive_file" "bundle" {
  type        = "zip"
  source_dir  = "${path.module}/src"
  output_path = "${path.root}/.terraform/build/${var.name}-uptime.zip"
}

resource "aws_sns_topic" "uptime" {
  name = "${var.name}-uptime"
  tags = var.tags
}

resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.uptime.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

resource "aws_ssm_parameter" "state" {
  name        = "/${var.name}/uptime-state"
  description = "Last known up/down state per URL (written by the uptime check)."
  type        = "String"
  value       = "{}"
  tags        = var.tags

  lifecycle {
    ignore_changes = [value]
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
  name               = "${var.name}-uptime-fn"
  assume_role_policy = data.aws_iam_policy_document.assume.json
  tags               = var.tags
}

resource "aws_cloudwatch_log_group" "fn" {
  name              = "/aws/lambda/${var.name}-uptime"
  retention_in_days = 7
  tags              = var.tags
}

data "aws_iam_policy_document" "fn" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.fn.arn}:*"]
  }
  statement {
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.uptime.arn]
  }
  statement {
    actions   = ["ssm:GetParameter", "ssm:PutParameter"]
    resources = [aws_ssm_parameter.state.arn]
  }
}

resource "aws_iam_role_policy" "fn" {
  name   = "uptime"
  role   = aws_iam_role.fn.id
  policy = data.aws_iam_policy_document.fn.json
}

resource "aws_lambda_function" "fn" {
  function_name    = "${var.name}-uptime"
  role             = aws_iam_role.fn.arn
  handler          = "index.handler"
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  memory_size      = 128
  timeout          = 60
  filename         = data.archive_file.bundle.output_path
  source_code_hash = data.archive_file.bundle.output_base64sha256

  environment {
    variables = {
      CHECK_URLS      = jsonencode(var.urls)
      STATE_PARAMETER = aws_ssm_parameter.state.name
      TOPIC_ARN       = aws_sns_topic.uptime.arn
      SITE_NAME       = var.site_name
    }
  }

  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.fn.name
  }

  tags       = var.tags
  depends_on = [aws_iam_role_policy.fn]
}

resource "aws_cloudwatch_event_rule" "schedule" {
  name                = "${var.name}-uptime"
  description         = "Runs the uptime check"
  schedule_expression = var.schedule
  tags                = var.tags
}

resource "aws_cloudwatch_event_target" "fn" {
  rule = aws_cloudwatch_event_rule.schedule.name
  arn  = aws_lambda_function.fn.arn
}

resource "aws_lambda_permission" "schedule" {
  statement_id  = "AllowSchedule"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.schedule.arn
}

output "function_name" {
  value = aws_lambda_function.fn.function_name
}
