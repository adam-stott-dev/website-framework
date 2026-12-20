# A monthly AWS budget that emails when spend is forecast to pass the limit
# and when it actually reaches 80% of it. The first two budgets in an account
# are free. Budgets alert; they never switch anything off.

variable "name" {
  type = string
}

variable "monthly_limit_usd" {
  type = number
}

variable "email" {
  type = string
}

variable "cost_filter_tag" {
  description = "Only count costs with this tag (\"key$value\"), e.g. \"site$mysite\". Tags must be activated as cost allocation tags in Billing. Null counts the whole account."
  type        = string
  default     = null
}

resource "aws_budgets_budget" "monthly" {
  name         = var.name
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_limit_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "cost_filter" {
    for_each = var.cost_filter_tag == null ? [] : [var.cost_filter_tag]
    content {
      name   = "TagKeyValue"
      values = [cost_filter.value]
    }
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.email]
  }
}
